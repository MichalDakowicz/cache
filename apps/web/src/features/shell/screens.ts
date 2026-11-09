import type { ComponentType } from 'react';
import type { Section } from '../../lib/route';

/** Each unit that builds a section's content adds its screen here. */
export const screens: Partial<Record<Section, ComponentType>> = {};
