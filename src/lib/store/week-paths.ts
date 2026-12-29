import { assertDate, assertWeek } from "../schemas/calendar";
import { assertPlatform } from "../schemas/enums";

export function weekDir(week: string): string {
  return `weeks/${assertWeek(week)}`;
}

export function briefPath(week: string): string {
  return `${weekDir(week)}/brief.md`;
}

export function pillarPath(week: string): string {
  return `${weekDir(week)}/pillar.md`;
}

function backupPath(path: string, stamp: string): string {
  return path.replace(/\.md$/, `.backup-${stamp.replace(/[:.]/g, "-")}.md`);
}

export function briefBackupPath(week: string, stamp: string): string {
  return backupPath(briefPath(week), stamp);
}

export function pillarBackupPath(week: string, stamp: string): string {
  return backupPath(pillarPath(week), stamp);
}

function weekDayDir(week: string, date: string): string {
  return `${weekDir(week)}/days/${assertDate(date)}`;
}

export function weekPostPath(week: string, date: string, platform: string): string {
  return `${weekDayDir(week, date)}/${assertPlatform(platform)}.md`;
}

export function weekRawPath(week: string, date: string, platform: string): string {
  return `${weekDayDir(week, date)}/raw/${assertPlatform(platform)}.md`;
}

export function weekDeckPath(week: string, date: string, channel: string): string {
  return `${weekDayDir(week, date)}/${assertPlatform(channel)}-deck.json`;
}
