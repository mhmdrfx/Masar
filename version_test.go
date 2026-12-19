package main

import (
	"fmt"
	"os"
	"strings"
	"testing"
)

// The version is written in several files. A release must not go out with some of them left behind.
func TestVersionIsTheSameEverywhere(t *testing.T) {
	v := currentAppVersion
	minor := v[:strings.LastIndex(v, ".")]
	for file, want := range map[string][]string{
		"frontend/package.json":                 {fmt.Sprintf(`"version": "%s"`, v)},
		"frontend/package-lock.json":            {fmt.Sprintf("\"name\": \"masar-frontend\",\n  \"version\": \"%s\"", v), fmt.Sprintf("\"name\": \"masar-frontend\",\n      \"version\": \"%s\"", v)},
		"frontend/src/App.jsx":                  {fmt.Sprintf(`useAppVersion() || "%s"`, v)},
		"build/windows/wails.exe.manifest":      {fmt.Sprintf(`version="%s.0"`, v)},
		"README.md":                             {"Release-v" + v + "-"},
		"SECURITY.md":                           {"`v" + v + "`", "`" + minor + ".x`"},
		".github/ISSUE_TEMPLATE/bug_report.yml": {fmt.Sprintf(`value: "v%s"`, v)},
	} {
		data, err := os.ReadFile(file)
		if err != nil {
			t.Error(err)
			continue
		}
		text := strings.ReplaceAll(string(data), "\r\n", "\n")
		for _, w := range want {
			if !strings.Contains(text, w) {
				t.Errorf("%s does not contain %q", file, w)
			}
		}
	}
}
