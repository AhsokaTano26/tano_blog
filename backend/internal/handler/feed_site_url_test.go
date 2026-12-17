package handler

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
	"tano_blog/backend/internal/model"
)

func TestPublicFeedsFollowSiteURLChanges(t *testing.T) {
	t.Setenv("SITE_URL", "https://previous.example.test/")
	db, _ := contentDB(t)
	contentCreate(t, db, &model.Post{Slug: "example", Title: "Example", Status: "published"})
	h := NewFeedHandler(db)
	r := gin.New()
	r.GET("/robots.txt", h.Robots)
	r.GET("/sitemap.xml", h.Sitemap)
	r.GET("/rss.xml", h.RSS)

	check := func(base string) {
		t.Helper()
		for _, path := range []string{"/robots.txt", "/sitemap.xml", "/rss.xml"} {
			w := httptest.NewRecorder()
			r.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "https://alias.example.test"+path, nil))
			if w.Code != http.StatusOK {
				t.Fatalf("%s returned %d", path, w.Code)
			}
			body := w.Body.String()
			switch path {
			case "/robots.txt":
				want := "User-agent: *\nAllow: /\n\nSitemap: " + base + "/sitemap.xml\n"
				if body != want || !strings.HasPrefix(w.Header().Get("Content-Type"), "text/plain") {
					t.Fatalf("unexpected robots response %q, want %q", body, want)
				}
			case "/sitemap.xml":
				if !strings.Contains(body, "<loc>"+base+"/posts/example</loc>") {
					t.Fatalf("sitemap does not use %q", base)
				}
			case "/rss.xml":
				if !strings.Contains(body, "<link>"+base+"</link>") ||
					!strings.Contains(body, "<link>"+base+"/posts/example</link>") {
					t.Fatalf("RSS does not use %q", base)
				}
			}
		}
	}

	// The same running handlers must observe admin changes without a restart.
	check("https://previous.example.test")
	setting := model.SiteConfig{Key: "site_url", Value: " https://primary.example.test/ "}
	contentCreate(t, db, &setting)
	check("https://primary.example.test")
	for _, tc := range []struct{ stored, want string }{
		{"https://next.example.test/blog/", "https://next.example.test/blog"},
		{"https://invalid.example.test/\nDisallow: /", "https://previous.example.test"},
		{"", "https://previous.example.test"},
	} {
		if err := db.Model(&setting).Update("value", tc.stored).Error; err != nil {
			t.Fatal(err)
		}
		check(tc.want)
	}
	t.Setenv("SITE_URL", "")
	check("https://tano.asia")
}
