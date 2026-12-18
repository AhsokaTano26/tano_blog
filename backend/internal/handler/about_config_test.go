package handler

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
	"tano_blog/backend/internal/model"
	"tano_blog/backend/internal/testutil"
)

func TestAboutFingerprintFollowsAdminSettings(t *testing.T) {
	db := testutil.Database(t, &model.SiteConfig{})
	h := NewSiteConfigHandler(db, nil, "", "")
	router := gin.New()
	router.GET("/config/public", h.GetPublic)
	router.GET("/config/about", h.GetPublic)
	router.GET("/admin/config", h.Get)

	const key = "about_gpg_fingerprint"
	read := func(path string) string {
		t.Helper()
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
		var result struct {
			Config map[string]any `json:"config"`
		}
		if err := json.Unmarshal(rec.Body.Bytes(), &result); err != nil || rec.Code != http.StatusOK {
			t.Fatalf("read %s: HTTP %d, %v", path, rec.Code, err)
		}
		value, _ := result.Config[key].(string)
		return value
	}
	if read("/config/about") != "" {
		t.Fatal("unexpected default fingerprint")
	}
	for _, count := range []int{10, 16} {
		value := strings.Repeat("aB12 \t", count)
		if rec := configUpdateCall(t, h, map[string]string{key: value}); rec.Code != http.StatusOK {
			t.Fatal(rec.Body.String())
		}
		for _, path := range []string{"/admin/config", "/config/about"} {
			if read(path) != strings.Repeat("AB12", count) {
				t.Fatalf("missing or incorrectly normalized fingerprint on %s", path)
			}
		}
		if read("/config/public") != "" {
			t.Fatal("fingerprint should be confined to the About endpoint")
		}
	}
	for _, invalid := range []string{"0123456789abcdef", strings.Repeat("g", 40), "-----BEGIN PGP PRIVATE KEY BLOCK-----"} {
		if rec := configUpdateCall(t, h, map[string]string{key: invalid}); rec.Code != http.StatusBadRequest {
			t.Fatalf("invalid fingerprint returned %d", rec.Code)
		}
	}
	if read("/config/about") != strings.Repeat("AB12", 16) {
		t.Fatal("invalid input replaced the saved fingerprint")
	}
	if rec := configUpdateCall(t, h, map[string]string{key: " "}); rec.Code != http.StatusOK || read("/config/about") != "" {
		t.Fatal("clearing the setting did not hide the fingerprint")
	}
	if err := h.repo.Upsert(key, "invalid import", "string"); err != nil {
		t.Fatal(err)
	}
	if read("/config/about") != "" {
		t.Fatal("unvalidated imported content was exposed on the public About endpoint")
	}
}
