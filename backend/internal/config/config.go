package config

import (
	"crypto/rand"
	"encoding/hex"
	"log"
	"net/url"
	"os"
	"strconv"
	"strings"
	"time"
)

type Config struct {
	Server               ServerConfig
	Database             DatabaseConfig
	JWT                  JWTConfig
	Upload               UploadConfig
	BackupDir            string
	AdminPassword        string
	SyncKeyEncryptionKey string
}

type ServerConfig struct {
	Port           string
	ReadTimeout    time.Duration
	WriteTimeout   time.Duration
	RequestTimeout time.Duration
	UploadTimeout  time.Duration
}

type DatabaseConfig struct {
	DSN     string
	MaxOpen int
	MaxIdle int
}

type JWTConfig struct {
	Secret               string
	Expiration           time.Duration
	RememberMeExpiration time.Duration
}

type UploadConfig struct {
	Dir        string
	MaxImageMB int64
	MaxAudioMB int64
	MaxVideoMB int64
}

func Load() *Config {
	jwtSecret := os.Getenv("JWT_SECRET")
	if jwtSecret == "" {
		// Generate a random JWT secret for development
		b := make([]byte, 32)
		if _, err := rand.Read(b); err != nil {
			log.Fatalf("FATAL: failed to generate random JWT secret: %v", err)
		}
		jwtSecret = hex.EncodeToString(b)
		log.Printf("WARNING: JWT_SECRET not set, generated random secret. JWTs will be invalid on restart.")
		log.Printf("WARNING: Set JWT_SECRET environment variable for persistent sessions.")
	}
	dbDSN := os.Getenv("DB_DSN")
	if dbDSN == "" {
		log.Fatal("FATAL: DB_DSN environment variable is required")
	}

	return &Config{
		Server: ServerConfig{
			Port:           getEnv("SERVER_PORT", "8080"),
			RequestTimeout: time.Duration(positiveEnv("REQUEST_TIMEOUT_SECONDS", 30)) * time.Second,
			UploadTimeout:  time.Duration(positiveEnv("UPLOAD_TIMEOUT_SECONDS", 1800)) * time.Second,
		},
		Database: DatabaseConfig{
			DSN:     dbDSN,
			MaxOpen: positiveEnv("DB_MAX_OPEN_CONNS", 20),
			MaxIdle: positiveEnv("DB_MAX_IDLE_CONNS", 10),
		},
		JWT: JWTConfig{
			Secret:               jwtSecret,
			Expiration:           2 * time.Hour,
			RememberMeExpiration: 7 * 24 * time.Hour,
		},
		Upload: UploadConfig{
			Dir:        getEnv("UPLOAD_DIR", "./uploads"),
			MaxImageMB: getEnvInt64("UPLOAD_MAX_IMAGE_MB", 50),
			MaxAudioMB: getEnvInt64("UPLOAD_MAX_AUDIO_MB", 200),
			MaxVideoMB: getEnvInt64("UPLOAD_MAX_VIDEO_MB", 2048),
		},
		BackupDir:            getEnv("BACKUP_DIR", "./backups"),
		AdminPassword:        os.Getenv("ADMIN_PASSWORD"),
		SyncKeyEncryptionKey: os.Getenv("SYNC_KEY_ENCRYPTION_KEY"),
	}
}

// ResolveSiteURL keeps public feeds and crawler directives on the same base URL.
// SITE_URL supplies the initial value and a fallback for an unset site setting.
func ResolveSiteURL(stored string) string {
	for _, raw := range []string{stored, os.Getenv("SITE_URL")} {
		base := strings.TrimSpace(raw)
		u, err := url.Parse(base)
		if err != nil || (u.Scheme != "https" && u.Scheme != "http") || u.Hostname() == "" ||
			u.User != nil || strings.ContainsAny(base, "?#") {
			continue
		}
		return strings.TrimRight(u.String(), "/")
	}
	return "https://tano.asia"
}

func positiveEnv(key string, fallback int) int {
	value := getEnvInt64(key, int64(fallback))
	if value <= 0 || value > 100000 {
		return fallback
	}
	return int(value)
}

func getEnv(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}

func getEnvInt64(key string, fallback int64) int64 {
	if v := os.Getenv(key); v != "" {
		if i, err := strconv.ParseInt(v, 10, 64); err == nil {
			return i
		}
	}
	return fallback
}
