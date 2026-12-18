'use client';

import { useLocalTransition } from '@/lib/use-local-transition';

import { AdminPageHeader } from '@/components/AdminPageHeader';

import { Checkbox } from '@/components/ui/Checkbox';
import { Slider } from '@/components/ui/Slider';
import { Textarea } from '@/components/ui/Textarea';
import { Input } from '@/components/ui/Input';
import { useState, useEffect, useCallback, useLayoutEffect, useRef } from 'react';
import { api } from '@/lib/api';
import { normalizeGpgFingerprint } from '@/lib/gpg-fingerprint';
import { Save, Globe, FileText, Palette, MessageSquare, Code, Mail, User, Plus, Trash2, Cpu, Zap, AlertTriangle, Info, ArrowUpCircle, GitCompare, Shield } from 'lucide-react';
import { Loading } from '@/components/Loading';
import { Select } from '@/components/ConfirmDialog';
import { MediaField } from '@/components/MediaField';
import { EntryAnimationSettings } from '@/components/EntryAnimationSettings';
import { requestError, useLatestRequest } from '@/lib/request-feedback';
import { AdminRequestFeedback, AdminToast, useAdminNotice } from '@/components/AdminToast';


const contactTypes = [
  { value: 'email', label: '邮箱' },
  { value: 'github', label: 'GitHub' },
  { value: 'twitter', label: 'Twitter/X' },
  { value: 'bilibili', label: 'B站' },
  { value: 'telegram', label: 'Telegram' },
  { value: 'qq', label: 'QQ' },
  { value: 'link', label: '链接' },
];

const tabs = [
  { key: 'basic', label: '基本设置', icon: Globe },
  { key: 'article', label: '文章设置', icon: FileText },
  { key: 'appearance', label: '外观设置', icon: Palette },
  { key: 'entry-animation', label: '进入动画', icon: Zap },
  { key: 'comment', label: '评论设置', icon: MessageSquare },
  { key: 'turnstile', label: '人机验证', icon: Shield },
  { key: 'ai', label: 'AI 设置', icon: Cpu },
  { key: 'email', label: '邮件通知', icon: Mail },
  { key: 'injection', label: '代码注入', icon: Code },
  { key: 'danger', label: '危险操作', icon: AlertTriangle },
  { key: 'about', label: '关于', icon: Info },
];

export default function AdminSettings() {
  const [config, setConfig] = useState<Record<string, string>>({});
  const fingerprint = normalizeGpgFingerprint(config.about_gpg_fingerprint);
  const latestConfig = useRef(config);
  useLayoutEffect(() => { latestConfig.current = config; }, [config]);
  const [saving, setSaving] = useState(false);
  const [notice, notify] = useAdminNotice();
  const [activeTab, setActiveTab] = useState('basic');
  const panelRef = useLocalTransition<HTMLDivElement>(activeTab);
  const [testing, setTesting] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [clearStep, setClearStep] = useState(0); // 0=hidden, 1=first confirm, 2=type CLEAR_ALL
  const [latestVersion, setLatestVersion] = useState<string | null>(null);
  const [checkingVersion, setCheckingVersion] = useState(true);
  const [versionError, setVersionError] = useState('');
  const [versionRetry, setVersionRetry] = useState(0);
  const [changelog, setChangelog] = useState<string[]>([]);

  function parseSemver(v: string): number[] {
    return v.replace(/^v/, '').split('.').map(Number);
  }

  function isNewerVersion(latest: string, current: string): boolean {
    const lp = parseSemver(latest);
    const cp = parseSemver(current);
    for (let i = 0; i < 3; i++) {
      if ((lp[i] || 0) > (cp[i] || 0)) return true;
      if ((lp[i] || 0) < (cp[i] || 0)) return false;
    }
    return false;
  }

  function getContacts(): { type: string; value: string }[] {
    try { return JSON.parse(config.profile_contacts || '[]'); } catch { return []; }
  }
  function setContacts(contacts: { type: string; value: string }[]) {
    setConfig({ ...config, profile_contacts: JSON.stringify(contacts) });
  }

  const settings = useLatestRequest(useCallback(() => api.admin.config.get(), []), '加载设置失败');
  useEffect(() => { if (settings.data) setConfig(settings.data.config); }, [settings.data]);

  useEffect(() => {
    setClearStep(0);
  }, [activeTab]);

  useEffect(() => {
    setCheckingVersion(true);
    setVersionError('');
    async function fetchVersionInfo() {
      const current = process.env.NEXT_PUBLIC_APP_VERSION;
      const isDev = !current || current === 'dev';

      const data = await api.admin.checkVersion(isDev ? undefined : current);

      if (data.latest) {
        if (isDev) {
          setLatestVersion(data.latest);
        } else if (isNewerVersion(data.latest, current)) {
          setLatestVersion(data.latest);
        }
      }

      if (data.changelog && data.changelog.length > 0) {
        setChangelog(data.changelog);
      } else if (isDev && data.latest) {
        const clData = await api.admin.checkVersion(data.latest);
        if (clData.changelog) {
          setChangelog(clData.changelog);
        }
      }
    }

    fetchVersionInfo().catch(cause => setVersionError(requestError(cause, '检查版本更新失败'))).finally(() => setCheckingVersion(false));
  }, [versionRetry]);

  async function handleSave() {
    if (fingerprint === null) {
      setActiveTab('basic');
      notify('GPG 公钥指纹应为 40 或 64 位十六进制字符', 'error');
      return;
    }
    setSaving(true);
    notify('');
    let saved = false;
    const submitted = config;
    try {
      await api.admin.config.update(submitted.about_gpg_fingerprint === undefined
        ? submitted : { ...submitted, about_gpg_fingerprint: fingerprint });
      saved = true;
      // Re-fetch config to ensure UI is in sync with server
      const res = await api.admin.config.get();
      const newerEdits = latestConfig.current !== submitted;
      setConfig(current => current === submitted ? res.config : current);
      notify(newerEdits ? '提交的设置已保存，仍有未保存的修改' : '设置已保存');
    } catch (cause) {
      notify(requestError(cause, saved ? '设置已保存，但重新读取配置失败' : '保存失败'), 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleTestEmail() {
    setTesting(true);
    notify('');
    try {
      const res = await api.admin.config.testEmail();
      notify(res.message || '测试邮件已发送');
    } catch (e: any) {
      notify(requestError(e, '发送测试邮件失败'), 'error');
    }
    setTesting(false);
  }

  async function handleClearAll() {
    setClearing(true);
    notify('');
    try {
      const res = await api.admin.restore.clearAll();
      notify(res.message || '已清空全站数据');
    } catch (e: any) {
      notify(requestError(e, '清空数据失败'), 'error');
    }
    setClearing(false);
    setClearStep(0);
  }

  const inputClass = "w-full px-3 py-2.5 rounded-lg text-sm outline-none";
  const inputStyle = { border: '1px solid var(--glass-border)', background: 'var(--surface-bg)', color: 'var(--text-primary)' };

  if (settings.loading && !settings.data) return <Loading />;
  if (!settings.data) return <AdminRequestFeedback error={settings.error} onRetry={settings.reload} pending={settings.loading} />;

  return (
    <div className="admin-page">
      <AdminPageHeader title="设置" description="调整站点信息、外观和功能，让博客保持你的风格。" section="站点管理" />

      <AdminToast {...notice} />

      <div className="glass-card rounded-xl overflow-hidden">
        {/* Tab navigation */}
        <div className="admin-tabs" role="group" aria-label="设置分区" style={{ borderBottom: '1px solid var(--glass-border)' }}>
          {tabs.map(tab => (
            <button key={tab.key} aria-pressed={activeTab === tab.key} onClick={() => setActiveTab(tab.key)}
              className="flex shrink-0 items-center gap-2 px-5 py-3 text-sm font-medium transition-colors relative"
              style={{ color: activeTab === tab.key ? 'var(--primary)' : 'var(--text-secondary)' }}>
              <tab.icon className="w-4 h-4" />
              {tab.label}
              {activeTab === tab.key && (
                <div className="absolute bottom-0 left-0 right-0 h-0.5 rounded-full" style={{ background: 'var(--primary)' }} />
              )}
            </button>
          ))}
        </div>

        {/* Tab content */}
        <div ref={panelRef} className={`p-6 mx-auto ${activeTab === 'injection' ? 'max-w-3xl' : 'max-w-2xl'}`}>
          {activeTab === 'entry-animation' && <EntryAnimationSettings />}
          {activeTab === 'basic' && (
            <div className="space-y-5">
              <div>
                <label htmlFor="admin-settings-field-1" className="block text-sm font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>站点标题</label>
                <Input id="admin-settings-field-1" type="text" value={config.site_title || ''} onChange={e => setConfig({ ...config, site_title: e.target.value })}
                  className={inputClass} style={inputStyle} />
              </div>
              <div>
                <label htmlFor="admin-settings-field-2" className="block text-sm font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>站点描述</label>
                <Textarea id="admin-settings-field-2" value={config.site_description || ''} onChange={e => setConfig({ ...config, site_description: e.target.value })} rows={2}
                  className={`${inputClass} resize-none`} style={inputStyle} />
              </div>
              <div>
                <label htmlFor="admin-settings-field-3" className="block text-sm font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>站点 URL</label>
                <Input id="admin-settings-field-3" type="url" value={config.site_url || ''} onChange={e => setConfig({ ...config, site_url: e.target.value })}
                  className={`${inputClass} font-mono`} style={inputStyle} />
              </div>
              <div>
                <label htmlFor="admin-settings-field-4" className="block text-sm font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>页脚文本</label>
                <Input id="admin-settings-field-4" type="text" value={config.footer_text || ''} onChange={e => setConfig({ ...config, footer_text: e.target.value })}
                  className={inputClass} style={inputStyle} />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>站点 Favicon</label>
                <MediaField value={config.site_favicon || ''} onChange={url => setConfig({ ...config, site_favicon: url })} previewSize={32} placeholder="/favicon.ico" filterType="image" />
                <p className="text-xs mt-1" style={{ color: 'var(--text-info)' }}>建议尺寸 32×32，支持 .ico / .png / .svg</p>
              </div>

              {/* About page content */}
              <div className="pt-4" style={{ borderTop: '1px solid var(--glass-border)' }}>
                <label htmlFor="about-gpg-fingerprint" className="block text-sm font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>GPG 公钥指纹</label>
                <Input id="about-gpg-fingerprint" type="text" autoComplete="off" spellCheck={false}
                  value={config.about_gpg_fingerprint || ''}
                  onChange={e => setConfig({ ...config, about_gpg_fingerprint: e.target.value })}
                  aria-describedby="about-gpg-hint" aria-invalid={fingerprint === null}
                  placeholder="留空则隐藏" className={`${inputClass} font-mono`} style={inputStyle} />
                <p id="about-gpg-hint" className="text-xs mt-1.5 leading-relaxed" style={{ color: fingerprint === null ? 'var(--color-error)' : 'var(--text-info)' }}>
                  显示在新版关于页的联系方式下方。请填写 40 或 64 位十六进制指纹，可带空格。请勿粘贴密钥正文。
                </p>
              </div>
              <div>
                <div className="flex items-center gap-2 mb-3">
                  <FileText className="w-4 h-4" style={{ color: 'var(--text-info)' }} />
                  <label htmlFor="about-content" className="text-sm font-medium" style={{ color: 'var(--text-secondary)' }}>关于页面</label>
                </div>
                <p id="about-content-hint" className="text-xs mb-2 leading-relaxed" style={{ color: 'var(--text-info)' }}>
                  内容显示在关于页头像和简介下方。支持 Markdown 和白名单内的 HTML，可直接粘贴 Gravatar 个人名片。脚本、事件属性和自定义样式表会被过滤。
                </p>
                <Textarea id="about-content" aria-describedby="about-content-hint"
                  value={config.about_content || ''}
                  onChange={e => setConfig({ ...config, about_content: e.target.value })}
                  rows={12}
                  placeholder="输入 Markdown 或粘贴 HTML…"
                  className={`${inputClass} resize-y font-mono text-sm leading-relaxed`}
                  style={inputStyle}
                />
              </div>
            </div>
          )}

          {activeTab === 'article' && (
            <div className="space-y-5">
              <div>
                <label htmlFor="admin-settings-field-5" className="block text-sm font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>每页文章数</label>
                <Input id="admin-settings-field-5" type="number" min="1" max="50" value={config.posts_per_page || '10'} onChange={e => setConfig({ ...config, posts_per_page: e.target.value })}
                  className="w-32 px-3 py-2.5 rounded-lg text-sm outline-none" style={inputStyle} />
              </div>
              <div>
                <label htmlFor="admin-settings-field-6" className="block text-sm font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>摘要字数</label>
                <Input id="admin-settings-field-6" type="number" min="50" max="500" value={config.excerpt_length || '200'} onChange={e => setConfig({ ...config, excerpt_length: e.target.value })}
                  className="w-32 px-3 py-2.5 rounded-lg text-sm outline-none" style={inputStyle} />
              </div>
            </div>
          )}

          {activeTab === 'appearance' && (
            <div className="space-y-5">
              <div>
                <Checkbox label="开放旧版界面" checked={config.legacy_ui_enabled === 'true'}
                  aria-describedby="legacy-ui-help"
                  onChange={checked => setConfig(current => ({ ...current, legacy_ui_enabled: String(checked) }))} />
                <p id="legacy-ui-help" className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
                  保存后在前台页脚显示旧版入口。关闭时，旧版网址也无法访问。
                </p>
              </div>
              <div>
                <label htmlFor="admin-settings-field-7" className="block text-sm font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>默认主题</label>
                <Select id="admin-settings-field-7" aria-label="默认主题" value={config.default_theme || 'dark'}
                  onChange={v => setConfig({ ...config, default_theme: v })}
                  options={[
                    { value: 'dark', label: '深色' },
                    { value: 'light', label: '浅色' },
                    { value: 'system', label: '跟随系统' },
                  ]} />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>主题色</label>
                <div className="flex items-center gap-3">
                  <Slider
                    type="range"
                    aria-label="主题色"
                    min="0"
                    max="360"
                    value={config.accent_color || '225'}
                    onChange={e => setConfig({ ...config, accent_color: e.target.value })}
                    className="flex-1 h-2 rounded-full appearance-none cursor-pointer"
                    style={{
                      background: `linear-gradient(to right,
                        hsl(0,60%,50%), hsl(60,60%,50%), hsl(120,60%,50%),
                        hsl(180,60%,50%), hsl(240,60%,50%), hsl(300,60%,50%), hsl(360,60%,50%))`
                    }}
                  />
                  <div className="w-8 h-8 rounded-lg flex-shrink-0"
                    style={{ backgroundColor: `hsl(${config.accent_color || '225'}, 60%, 50%)`, border: '1px solid var(--glass-border)' }} />
                  <span className="text-sm w-14 font-mono" style={{ color: 'var(--text-secondary)' }}>{config.accent_color || '225'}°</span>
                </div>
                {/* Preset shortcuts */}
                <div className="flex items-center gap-4 mt-3">
                  {[
                    { hue: 0, label: '红色' },
                    { hue: 200, label: '蓝绿色' },
                    { hue: 250, label: '青色' },
                    { hue: 345, label: '粉红色' },
                  ].map((preset) => (
                    <button
                      key={preset.hue}
                      onClick={() => setConfig({ ...config, accent_color: String(preset.hue) })}
                      className="flex items-center gap-1.5 text-sm transition-colors"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      <div className="w-3 h-3 rounded-full"
                        style={{ backgroundColor: `hsl(${preset.hue}, 60%, 50%)` }} />
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'comment' && (
            <div className="space-y-5">
              <div>
                <label className="block text-sm font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>评论功能</label>
                <div className="flex gap-2">
                  <button onClick={() => setConfig({ ...config, comment_enabled: 'true' })}
                    className="px-4 py-2 rounded-lg text-sm transition-colors"
                    style={{
                      background: config.comment_enabled === 'true' ? 'hsl(142, 60%, 50%)' : 'var(--surface-bg)',
                      color: config.comment_enabled === 'true' ? '#fff' : 'var(--text-secondary)',
                      border: config.comment_enabled === 'true' ? 'none' : '1px solid var(--glass-border)',
                    }}>开启</button>
                  <button onClick={() => setConfig({ ...config, comment_enabled: 'false' })}
                    className="px-4 py-2 rounded-lg text-sm transition-colors"
                    style={{
                      background: config.comment_enabled === 'false' ? 'hsl(0, 60%, 55%)' : 'var(--surface-bg)',
                      color: config.comment_enabled === 'false' ? '#fff' : 'var(--text-secondary)',
                      border: config.comment_enabled === 'false' ? 'none' : '1px solid var(--glass-border)',
                    }}>关闭</button>
                </div>
              </div>

            </div>
          )}

          {activeTab === 'turnstile' && (
            <div className="space-y-5">
              <div>
                <label className="block text-sm font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>Turnstile 人机验证</label>
                <div className="flex gap-2 mb-3">
                  <button onClick={() => setConfig({ ...config, turnstile_enabled: 'true' })}
                    className="px-4 py-2 rounded-lg text-sm transition-colors"
                    style={{
                      background: config.turnstile_enabled === 'true' ? 'hsl(142, 60%, 50%)' : 'var(--surface-bg)',
                      color: config.turnstile_enabled === 'true' ? '#fff' : 'var(--text-secondary)',
                      border: config.turnstile_enabled === 'true' ? 'none' : '1px solid var(--glass-border)',
                    }}>开启</button>
                  <button onClick={() => setConfig({ ...config, turnstile_enabled: 'false' })}
                    className="px-4 py-2 rounded-lg text-sm transition-colors"
                    style={{
                      background: config.turnstile_enabled === 'false' ? 'hsl(0, 60%, 55%)' : 'var(--surface-bg)',
                      color: config.turnstile_enabled === 'false' ? '#fff' : 'var(--text-secondary)',
                      border: config.turnstile_enabled === 'false' ? 'none' : '1px solid var(--glass-border)',
                    }}>关闭</button>
                </div>
                <p className="text-xs mb-3" style={{ color: 'var(--text-info)' }}>Cloudflare 提供的免费人机验证服务，开启后可为不同模块分别启用验证</p>

                {config.turnstile_enabled === 'true' && (
                  <div className="space-y-4">
                    <div>
                      <label htmlFor="admin-settings-field-8" className="block text-sm font-medium mb-2" style={{ color: 'var(--text-secondary)' }}>Site Key</label>
                      <Input id="admin-settings-field-8" type="text" value={config.turnstile_sitekey || ''} onChange={e => setConfig({ ...config, turnstile_sitekey: e.target.value })}
                        placeholder="0x4AAAAAAA..."
                        className="w-full px-3 py-2 rounded-lg text-sm font-mono outline-none"
                        style={{ border: '1px solid var(--glass-border)', background: 'var(--surface-bg)', color: 'var(--text-primary)' }} />
                    </div>
                    <div>
                      <label htmlFor="admin-settings-field-9" className="block text-sm font-medium mb-2" style={{ color: 'var(--text-secondary)' }}>Secret Key</label>
                      <Input id="admin-settings-field-9" type="password" value={config.turnstile_secret || ''} onChange={e => setConfig({ ...config, turnstile_secret: e.target.value })}
                        placeholder="输入 Secret Key"
                        className="w-full px-3 py-2 rounded-lg text-sm font-mono outline-none"
                        style={{ border: '1px solid var(--glass-border)', background: 'var(--surface-bg)', color: 'var(--text-primary)' }} />
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-2" style={{ color: 'var(--text-secondary)' }}>启用模块</label>
                      <div className="flex flex-wrap gap-4">
                        {[
                          { key: 'comment', label: '评论提交' },
                          { key: 'link', label: '友链申请' },
                        ].map(mod => {
                          const modules = (config.turnstile_modules || 'comment,link').split(',').map(s => s.trim());
                          const checked = modules.includes(mod.key);
                          return (
                            <label key={mod.key} className="flex items-center gap-2 text-sm cursor-pointer" style={{ color: 'var(--text-primary)' }}>
                              <Checkbox checked={checked} onChange={() => {
                                const cur = (config.turnstile_modules || 'comment,link').split(',').map(s => s.trim()).filter(Boolean);
                                const next = checked ? cur.filter(k => k !== mod.key) : [...cur, mod.key];
                                setConfig({ ...config, turnstile_modules: next.join(',') });
                              }}
                                className="rounded" style={{ accentColor: 'var(--primary)' }} />
                              {mod.label}
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'ai' && (
            <div className="space-y-5">
              <div>
                <label className="block text-sm font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>AI 摘要生成</label>
                <div className="flex gap-2">
                  <button onClick={() => setConfig({ ...config, ai_enabled: 'true' })}
                    className="px-4 py-2 rounded-lg text-sm transition-colors"
                    style={{
                      background: config.ai_enabled === 'true' ? 'hsl(142, 60%, 50%)' : 'var(--surface-bg)',
                      color: config.ai_enabled === 'true' ? '#fff' : 'var(--text-secondary)',
                      border: config.ai_enabled === 'true' ? 'none' : '1px solid var(--glass-border)',
                    }}>开启</button>
                  <button onClick={() => setConfig({ ...config, ai_enabled: 'false' })}
                    className="px-4 py-2 rounded-lg text-sm transition-colors"
                    style={{
                      background: config.ai_enabled === 'false' ? 'hsl(0, 60%, 55%)' : 'var(--surface-bg)',
                      color: config.ai_enabled === 'false' ? '#fff' : 'var(--text-secondary)',
                      border: config.ai_enabled === 'false' ? 'none' : '1px solid var(--glass-border)',
                    }}>关闭</button>
                </div>
                <p className="text-xs mt-1.5" style={{ color: 'var(--text-info)' }}>开启后，可在文章编辑时使用 AI 自动生成摘要</p>
              </div>

              <div>
                <label htmlFor="admin-settings-field-10" className="block text-sm font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>API 地址</label>
                <Input id="admin-settings-field-10" type="url" value={config.ai_api_url || ''} onChange={e => setConfig({ ...config, ai_api_url: e.target.value })}
                  placeholder="https://api.openai.com/v1" className={`${inputClass} font-mono`} style={inputStyle} />
                <p className="text-xs mt-1" style={{ color: 'var(--text-info)' }}>OpenAI 兼容 API 地址，默认 https://api.openai.com/v1</p>
              </div>

              <div>
                <label htmlFor="admin-settings-field-11" className="block text-sm font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>API Key</label>
                <Input id="admin-settings-field-11" type="password" value={config.ai_api_key || ''} onChange={e => setConfig({ ...config, ai_api_key: e.target.value })}
                  placeholder="sk-..." className={inputClass} style={inputStyle} />
                <p className="text-xs mt-1" style={{ color: 'var(--text-info)' }}>OpenAI 或兼容服务的 API 密钥</p>
              </div>

              <div>
                <label htmlFor="admin-settings-field-12" className="block text-sm font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>模型名称</label>
                <Input id="admin-settings-field-12" type="text" value={config.ai_model || ''} onChange={e => setConfig({ ...config, ai_model: e.target.value })}
                  placeholder="gpt-3.5-turbo" className={inputClass} style={inputStyle} />
                <p className="text-xs mt-1" style={{ color: 'var(--text-info)' }}>使用的模型，如 gpt-3.5-turbo、gpt-4o、gpt-4o-mini 等</p>
              </div>
            </div>
          )}

          {activeTab === 'email' && (
            <div className="space-y-5">
              {/* Enable toggle */}
              <div>
                <label className="block text-sm font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>邮件通知</label>
                <div className="flex gap-2">
                  <button onClick={() => setConfig({ ...config, email_enabled: 'true' })}
                    className="px-4 py-2 rounded-lg text-sm transition-colors"
                    style={{
                      background: config.email_enabled === 'true' ? 'hsl(142, 60%, 50%)' : 'var(--surface-bg)',
                      color: config.email_enabled === 'true' ? '#fff' : 'var(--text-secondary)',
                      border: config.email_enabled === 'true' ? 'none' : '1px solid var(--glass-border)',
                    }}>开启</button>
                  <button onClick={() => setConfig({ ...config, email_enabled: 'false' })}
                    className="px-4 py-2 rounded-lg text-sm transition-colors"
                    style={{
                      background: config.email_enabled === 'false' ? 'hsl(0, 60%, 55%)' : 'var(--surface-bg)',
                      color: config.email_enabled === 'false' ? '#fff' : 'var(--text-secondary)',
                      border: config.email_enabled === 'false' ? 'none' : '1px solid var(--glass-border)',
                    }}>关闭</button>
                </div>
                <p className="text-xs mt-1.5" style={{ color: 'var(--text-info)' }}>开启后，新评论和评论审核通过时会发送邮件通知</p>
              </div>

              {/* Provider selection */}
              <div>
                <label htmlFor="admin-settings-field-13" className="block text-sm font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>邮件服务商</label>
                <Select id="admin-settings-field-13" aria-label="邮件服务商" value={config.email_provider || 'zeabur'}
                  onChange={v => setConfig({ ...config, email_provider: v })}
                  options={[
                    { value: 'zeabur', label: 'Zeabur Email' },
                    { value: 'smtp', label: 'SMTP（QQ邮箱、Gmail 等）' },
                  ]} />
              </div>

              {/* From address */}
              <div>
                <label htmlFor="admin-settings-field-14" className="block text-sm font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>发件人地址</label>
                <Input id="admin-settings-field-14" type="email" value={config.email_from || ''} onChange={e => setConfig({ ...config, email_from: e.target.value })}
                  placeholder="noreply@yourdomain.com" className={inputClass} style={inputStyle} />
              </div>

              {/* Zeabur fields */}
              {(config.email_provider || 'zeabur') === 'zeabur' && (
                <>
                  <div>
                    <label htmlFor="admin-settings-field-15" className="block text-sm font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>API Key</label>
                    <Input id="admin-settings-field-15" type="password" value={config.email_zeabur_api_key || ''} onChange={e => setConfig({ ...config, email_zeabur_api_key: e.target.value })}
                      placeholder="zs_your_api_key" className={inputClass} style={inputStyle} />
                  </div>
                  <div>
                    <label htmlFor="admin-settings-field-16" className="block text-sm font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>API URL</label>
                    <Input id="admin-settings-field-16" type="url" value={config.email_zeabur_api_url || 'https://api.zeabur.com/api/v1/zsend/emails'} onChange={e => setConfig({ ...config, email_zeabur_api_url: e.target.value })}
                      className={`${inputClass} font-mono`} style={inputStyle} />
                  </div>
                </>
              )}

              {/* SMTP fields */}
              {config.email_provider === 'smtp' && (
                <>
                  <div>
                    <label htmlFor="admin-settings-field-17" className="block text-sm font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>SMTP 主机</label>
                    <Input id="admin-settings-field-17" type="text" value={config.email_smtp_host || ''} onChange={e => setConfig({ ...config, email_smtp_host: e.target.value })}
                      placeholder="smtp.qq.com" className={inputClass} style={inputStyle} />
                  </div>
                  <div>
                    <label htmlFor="admin-settings-field-18" className="block text-sm font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>SMTP 端口</label>
                    <Input id="admin-settings-field-18" type="text" value={config.email_smtp_port || '587'} onChange={e => setConfig({ ...config, email_smtp_port: e.target.value })}
                      placeholder="587" className={`${inputClass} w-32`} style={inputStyle} />
                    <p className="text-xs mt-1" style={{ color: 'var(--text-info)' }}>587 (STARTTLS) 或 465 (SSL/TLS)</p>
                  </div>
                  <div>
                    <label htmlFor="admin-settings-field-19" className="block text-sm font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>用户名</label>
                    <Input id="admin-settings-field-19" type="text" value={config.email_smtp_username || ''} onChange={e => setConfig({ ...config, email_smtp_username: e.target.value })}
                      placeholder="your@email.com" className={inputClass} style={inputStyle} />
                  </div>
                  <div>
                    <label htmlFor="admin-settings-field-20" className="block text-sm font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>密码 / 授权码</label>
                    <Input id="admin-settings-field-20" type="password" value={config.email_smtp_password || ''} onChange={e => setConfig({ ...config, email_smtp_password: e.target.value })}
                      placeholder="SMTP 授权码" className={inputClass} style={inputStyle} />
                    <p className="text-xs mt-1" style={{ color: 'var(--text-info)' }}>QQ邮箱请使用授权码，非登录密码</p>
                  </div>
                </>
              )}

              {/* Test email */}
              <div className="pt-4" style={{ borderTop: '1px solid var(--glass-border)' }}>
                <label className="block text-sm font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>发送测试邮件</label>
                <p className="text-xs mb-2" style={{ color: 'var(--text-info)' }}>将发送测试邮件到个人资料中的管理员邮箱</p>
                <button onClick={handleTestEmail} disabled={testing}
                  className="px-4 py-2.5 rounded-lg text-sm font-medium text-white disabled:opacity-50 transition-colors"
                  style={{ background: 'var(--primary)' }}>
                  {testing ? '发送中...' : '发送测试邮件'}
                </button>
              </div>
            </div>
          )}

          {activeTab === 'injection' && (
            <div className="space-y-6">
              <div>
                <label htmlFor="admin-settings-field-21" className="block text-sm font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>全局 Head 注入</label>
                <p className="text-xs mb-2" style={{ color: 'var(--text-info)' }}>注入到所有页面的 &lt;head&gt; 中，可用于添加统计代码、自定义样式等</p>
                <Textarea id="admin-settings-field-21"
                  value={config.head_injection || ''}
                  onChange={e => setConfig({ ...config, head_injection: e.target.value })}
                  rows={6}
                  placeholder='&lt;script&gt;console.log("hello")&lt;/script&gt;'
                  className={`${inputClass} font-mono resize-none`} style={inputStyle}
                />
              </div>
              <div>
                <label htmlFor="admin-settings-field-22" className="block text-sm font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>内容页 Head 注入</label>
                <p className="text-xs mb-2" style={{ color: 'var(--text-info)' }}>仅注入到文章详情页的 &lt;head&gt; 中</p>
                <Textarea id="admin-settings-field-22"
                  value={config.content_head_injection || ''}
                  onChange={e => setConfig({ ...config, content_head_injection: e.target.value })}
                  rows={6}
                  placeholder='&lt;meta property="og:image" content="..." /&gt;'
                  className={`${inputClass} font-mono resize-none`} style={inputStyle}
                />
              </div>
              <div>
                <label htmlFor="admin-settings-field-23" className="block text-sm font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>页脚注入</label>
                <p className="text-xs mb-2" style={{ color: 'var(--text-info)' }}>显示在页脚分割线下方、版权和导航上方</p>
                <Textarea id="admin-settings-field-23"
                  value={config.footer_injection || ''}
                  onChange={e => setConfig({ ...config, footer_injection: e.target.value })}
                  rows={6}
                  placeholder='&lt;div&gt;自定义页脚内容&lt;/div&gt;'
                  className={`${inputClass} font-mono resize-none`} style={inputStyle}
                />
              </div>
            </div>
          )}

          {activeTab === 'danger' && (
            <div className="space-y-5">
              <div className="px-4 py-3 rounded-lg text-sm flex items-start gap-2"
                style={{ background: 'rgba(255, 100, 100, 0.1)', color: 'hsl(0, 60%, 55%)', border: '1px solid rgba(255, 100, 100, 0.2)' }}>
                <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                <span>以下操作将永久删除数据，不可恢复！请谨慎操作。</span>
              </div>

              <div className="p-5 rounded-xl" style={{ background: 'rgba(255, 100, 100, 0.05)', border: '1px solid rgba(255, 100, 100, 0.15)' }}>
                <h3 className="text-sm font-semibold mb-1 flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                  <Zap className="w-4 h-4" style={{ color: 'hsl(0, 60%, 55%)' }} />
                  清空全站数据
                </h3>
                <p className="text-xs mb-4" style={{ color: 'var(--text-info)' }}>
                  将删除所有文章、评论、媒体文件、分类、标签等全部数据，此操作不可撤销。
                </p>

                {clearStep === 0 && (
                  <button onClick={() => setClearStep(1)}
                    className="flex items-center gap-1.5 px-5 py-2.5 rounded-lg text-sm font-medium text-white transition-colors"
                    style={{ background: 'hsl(0, 60%, 55%)' }}>
                    <Trash2 className="w-4 h-4" />
                    清空全站数据
                  </button>
                )}

                {clearStep === 1 && (
                  <div className="space-y-3">
                    <p className="text-sm font-medium" style={{ color: 'hsl(0, 60%, 55%)' }}>
                      请在下方输入 <span className="font-mono font-bold">CLEAR_ALL</span> 确认清空所有数据：
                    </p>
                    <Input type="text" autoFocus
                      onChange={e => { if (e.target.value === 'CLEAR_ALL') setClearStep(2); }}
                      placeholder="输入 CLEAR_ALL 确认"
                      className="w-full px-3 py-2.5 rounded-lg text-sm outline-none font-mono"
                      style={{ border: '1px solid rgba(255, 100, 100, 0.3)', background: 'var(--surface-bg)', color: 'var(--text-primary)' }} />
                    <button onClick={() => setClearStep(0)}
                      className="text-sm" style={{ color: 'var(--text-info)' }}>
                      取消
                    </button>
                  </div>
                )}

                {clearStep === 2 && (
                  <div className="space-y-3">
                    <div className="px-4 py-3 rounded-lg text-sm"
                      style={{ background: 'rgba(255, 100, 100, 0.15)', color: 'hsl(0, 60%, 55%)', border: '1px solid rgba(255, 100, 100, 0.3)' }}>
                      最后一次确认：此操作将删除博客全部数据且不可恢复！
                    </div>
                    <div className="flex items-center gap-2">
                      <button onClick={handleClearAll} disabled={clearing}
                        className="flex items-center gap-1.5 px-5 py-2.5 rounded-lg text-sm font-medium text-white disabled:opacity-50 transition-colors"
                        style={{ background: 'hsl(0, 60%, 55%)' }}>
                        <Zap className="w-4 h-4" />
                        {clearing ? '清空中...' : '确认清空'}
                      </button>
                      <button onClick={() => setClearStep(0)}
                        className="px-4 py-2.5 rounded-lg text-sm transition-colors"
                        style={{ color: 'var(--text-secondary)', border: '1px solid var(--glass-border)' }}>
                        取消
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'about' && (
            <div className="space-y-5">
              {/* Version */}
              <div className="admin-form-section py-5">
                <h3 className="text-sm font-semibold mb-3 flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                  <Info className="w-4 h-4" style={{ color: 'var(--primary)' }} />
                  系统版本
                </h3>
                <div className="space-y-2 text-sm">
                  <div className="flex items-center justify-between py-2 px-3 rounded-lg" style={{ background: 'var(--surface-bg)' }}>
                    <span style={{ color: 'var(--text-secondary)' }}>应用版本</span>
                    <span className="font-mono" style={{ color: 'var(--text-primary)' }}>{process.env.NEXT_PUBLIC_APP_VERSION || 'dev'}</span>
                  </div>
                  <div className="flex items-center justify-between py-2 px-3 rounded-lg" style={{ background: 'var(--surface-bg)' }}>
                    <span style={{ color: 'var(--text-secondary)' }}>前端框架</span>
                    <span className="font-mono" style={{ color: 'var(--text-primary)' }}>Next.js 16</span>
                  </div>
                  <div className="flex items-center justify-between py-2 px-3 rounded-lg" style={{ background: 'var(--surface-bg)' }}>
                    <span style={{ color: 'var(--text-secondary)' }}>后端框架</span>
                    <span className="font-mono" style={{ color: 'var(--text-primary)' }}>Go + Gin</span>
                  </div>
                  <div className="flex items-center justify-between py-2 px-3 rounded-lg" style={{ background: 'var(--surface-bg)' }}>
                    <span style={{ color: 'var(--text-secondary)' }}>构建时间</span>
                    <span className="font-mono" style={{ color: 'var(--text-primary)' }}>{process.env.NEXT_PUBLIC_BUILD_TIME || '—'}</span>
                  </div>
                </div>
              </div>

              {/* Changelog */}
              <div className="admin-form-section py-5">
                <h3 className="text-sm font-semibold mb-3 flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                  <FileText className="w-4 h-4" style={{ color: 'var(--primary)' }} />
                  {process.env.NEXT_PUBLIC_APP_VERSION && process.env.NEXT_PUBLIC_APP_VERSION !== 'dev'
                    ? `更新日志 (${process.env.NEXT_PUBLIC_APP_VERSION})`
                    : '更新日志'}
                </h3>

                {/* Changelog content */}
                {checkingVersion ? (
                  <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>加载中...</p>
                ) : changelog.length > 0 ? (
                  <div className="space-y-1 text-sm">
                    {changelog.map((msg, i) => (
                      <div key={i} className="py-1.5 px-3 rounded-lg font-mono text-xs" style={{ background: 'var(--surface-bg)', color: 'var(--text-secondary)' }}>
                        {msg}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>暂无更新日志</p>
                )}
              </div>

              {/* Version upgrade banner */}
              {latestVersion && (
                <div className="p-4 rounded-xl flex items-start gap-3" style={{ background: 'rgba(34, 197, 94, 0.1)', border: '1px solid rgba(34, 197, 94, 0.3)' }}>
                  <ArrowUpCircle className="w-5 h-5 mt-0.5 shrink-0" style={{ color: '#22c55e' }} />
                  <div className="text-sm">
                    <div className="font-medium mb-1" style={{ color: '#22c55e' }}>新版本可用</div>
                    <p style={{ color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                      {latestVersion} 已发布，当前版本为 {process.env.NEXT_PUBLIC_APP_VERSION || 'dev'}。
                    </p>
                    <div className="mt-2 flex gap-3 text-xs">
                      <a href={`https://github.com/AhsokaTano26/tano_blog/releases/tag/${latestVersion}`} target="_blank" rel="noopener noreferrer"
                        className="flex items-center gap-1 px-3 py-1.5 rounded-lg transition-colors"
                        style={{ background: 'rgba(34, 197, 94, 0.15)', color: '#22c55e' }}>
                        <FileText className="w-3.5 h-3.5" />
                        更新日志
                      </a>
                      <a href={process.env.NEXT_PUBLIC_APP_VERSION && process.env.NEXT_PUBLIC_APP_VERSION !== 'dev'
                        ? `https://github.com/AhsokaTano26/tano_blog/compare/${process.env.NEXT_PUBLIC_APP_VERSION}...${latestVersion}`
                        : `https://github.com/AhsokaTano26/tano_blog/releases/tag/${latestVersion}`
                      } target="_blank" rel="noopener noreferrer"
                        className="flex items-center gap-1 px-3 py-1.5 rounded-lg transition-colors"
                        style={{ background: 'rgba(34, 197, 94, 0.1)', color: '#22c55e' }}>
                        <GitCompare className="w-3.5 h-3.5" />
                        变更对比
                      </a>
                    </div>
                  </div>
                </div>
              )}
              <AdminRequestFeedback error={versionError} onRetry={() => setVersionRetry(value => value + 1)} pending={checkingVersion} />

              {/* Links */}
              <div className="admin-form-section py-5">
                <h3 className="text-sm font-semibold mb-3" style={{ color: 'var(--text-primary)' }}>相关链接</h3>
                <div className="space-y-2 text-sm">
                  <a href="https://github.com/AhsokaTano26/tano_blog" target="_blank" rel="noopener noreferrer"
                    className="block py-2 px-3 rounded-lg transition-colors hover:bg-white/5"
                    style={{ color: 'var(--primary)' }}>
                    GitHub 仓库 ↗
                  </a>
                  <a href="/" target="_blank" rel="noopener noreferrer"
                    className="block py-2 px-3 rounded-lg transition-colors hover:bg-white/5"
                    style={{ color: 'var(--primary)' }}>
                    前台首页 ↗
                  </a>
                </div>
              </div>
            </div>
          )}

          {activeTab !== 'danger' && activeTab !== 'about' && activeTab !== 'entry-animation' && (
            <div className="admin-save-bar pt-4 mt-6" style={{ borderTop: '1px solid var(--glass-border)' }}>
              <button onClick={handleSave} disabled={saving}
                className="flex items-center gap-1.5 px-6 py-2.5 rounded-lg text-sm font-medium text-white disabled:opacity-50 transition-colors"
                style={{ background: 'var(--primary)' }}>
                <Save className="w-4 h-4" />
                {saving ? '保存中...' : '保存设置'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
