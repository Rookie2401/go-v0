import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = process.cwd();

describe('GoReview iOS safe areas', () => {
  it('keeps the tracked and generated Capacitor configurations edge-to-edge', () => {
    const tracked = fs.readFileSync(path.join(root, 'packages/goreview-ios/capacitor.config.ts'), 'utf8');
    const stageBuilder = fs.readFileSync(path.join(root, 'packages/goreview-ios/scripts/build-eas-project.mjs'), 'utf8');

    for (const source of [tracked, stageBuilder]) {
      expect(source).toContain("backgroundColor: '#211a15'");
      expect(source).toMatch(/ios:\s*\{\s*contentInset:\s*'never'/);
      expect(source).not.toMatch(/contentInset:\s*'automatic'/);
    }
  });

  it('uses GoReview chrome behind the native window and light status-bar content', () => {
    const controller = fs.readFileSync(
      path.join(root, 'packages/goreview-ios/ios/App/App/GoReviewViewController.swift'),
      'utf8',
    );
    const scene = fs.readFileSync(
      path.join(root, 'packages/goreview-ios/ios/App/App/SceneDelegate.swift'),
      'utf8',
    );
    const css = fs.readFileSync(path.join(root, 'packages/goreview/app/styles.css'), 'utf8');

    expect(controller).toMatch(/preferredStatusBarStyle:\s*UIStatusBarStyle\s*\{\s*\.lightContent\s*\}/);
    expect(scene).toContain('window?.backgroundColor = UIColor(red: 33.0 / 255.0, green: 26.0 / 255.0, blue: 21.0 / 255.0, alpha: 1)');
    expect(css).toMatch(/html\[data-edition="review"\]\s*\{\s*background:\s*#211a15;/);
  });
});
