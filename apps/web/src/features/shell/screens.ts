import type { ComponentType } from 'react';
import type { Section } from '../../lib/route';
import { AskScreen } from '../ask/AskScreen';
import { EnvsScreen } from '../envs/EnvsScreen';
import { NotesScreen } from '../notes/NotesScreen';
import { SettingsScreen } from '../settings/SettingsScreen';
import { VaultScreen } from '../vault/VaultScreen';

/** Each unit that builds a section's content adds its screen here. */
export const screens: Partial<Record<Section, ComponentType>> = {
  notes: NotesScreen,
  vault: VaultScreen,
  envs: EnvsScreen,
  ask: AskScreen,
  settings: SettingsScreen,
};
