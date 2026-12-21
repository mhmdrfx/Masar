package main

import (
	"os"
	"regexp"
	"testing"
)

// The installer runs as administrator, and RMDir /r follows folder links. Inside a folder that
// other users can write to, a planted link would make it delete files anywhere on the PC.
func TestInstallerNeverDeletesFoldersRecursively(t *testing.T) {
	data, err := os.ReadFile("build/windows/installer/project.nsi")
	if err != nil {
		t.Fatal(err)
	}
	if line := regexp.MustCompile(`(?im)^\s*RMDir\s.*/r\b.*$`).Find(data); line != nil {
		t.Errorf("recursive delete: %q", line)
	}
}
