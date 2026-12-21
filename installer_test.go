package main

import (
	"os"
	"regexp"
	"testing"
)

// The installer runs as administrator, and RMDir /r follows folder links. Inside a folder that
// other users can write to, a planted link would make it delete files anywhere on the PC.
func TestInstallerNeverDeletesFoldersRecursively(t *testing.T) {
	recursive := regexp.MustCompile(`(?im)^\s*RMDir\s.*/r\b.*$`)
	for _, file := range []string{"build/windows/installer/project.nsi", "build/windows/installer/wails_tools.nsh"} {
		data, err := os.ReadFile(file)
		if err != nil {
			t.Error(err)
			continue
		}
		if line := recursive.Find(data); line != nil {
			t.Errorf("%s: %q", file, line)
		}
	}
}
