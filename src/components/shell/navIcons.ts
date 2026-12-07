import {
  BarChart3,
  Briefcase,
  Building2,
  Crown,
  FlaskConical,
  Globe,
  Landmark,
  Settings,
  Sparkles,
  Swords,
  Users,
  UsersRound,
} from 'lucide-react';
import type { TabId } from '../../types/game';

export type NavIconComponent = typeof Building2;

export const NAV_ICONS: Record<TabId, NavIconComponent> = {
  empire: Building2,
  businesses: Briefcase,
  managers: Users,
  finance: Landmark,
  global: Globe,
  competitors: Swords,
  multiplayer: UsersRound,
  research: FlaskConical,
  upgrades: Sparkles,
  prestige: Crown,
  stats: BarChart3,
  settings: Settings,
};
