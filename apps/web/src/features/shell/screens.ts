import type { ComponentType } from 'react';
import type { Section } from '../../lib/route';
import { NotesScreen } from '../notes/NotesScreen';
import { SettingsScreen } from '../settings/SettingsScreen';

/** Each unit that builds a section's content adds its screen here. */
export const screens: Partial<Record<Section, ComponentType>> = {
  notes: NotesScreen,
  settings: SettingsScreen,
};
