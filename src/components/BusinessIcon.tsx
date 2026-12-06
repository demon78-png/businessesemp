import {
  BatteryCharging,
  Building2,
  Car,
  Code2,
  Coffee,
  Cpu,
  CreditCard,
  Croissant,
  CupSoda,
  Factory,
  Film,
  FlaskConical,
  Gamepad2,
  Globe,
  HeartPulse,
  Home,
  Hotel,
  Landmark,
  Laptop,
  Mic,
  Music,
  Newspaper,
  Pizza,
  Plane,
  Rocket,
  Server,
  Shield,
  Ship,
  Smartphone,
  Store,
  Sun,
  Train,
  TrendingUp,
  Trophy,
  Truck,
  Tv,
  Utensils,
  Warehouse,
  Wind,
  Wrench,
  Zap,
} from 'lucide-react';
import type { IndustryId } from '../types/game';

interface BusinessIconProps {
  iconKey: string;
  className?: string;
}

export interface IndustryVisualStyle {
  frameClass: string;
  iconClass: string;
}

const INDUSTRY_STYLES: Record<IndustryId, IndustryVisualStyle> = {
  food_hospitality: {
    frameClass: 'bg-amber-500/12 border-amber-500/30',
    iconClass: 'text-amber-400',
  },
  real_estate: {
    frameClass: 'bg-blue-500/12 border-blue-500/30',
    iconClass: 'text-blue-400',
  },
  technology: {
    frameClass: 'bg-sky-500/12 border-sky-500/30',
    iconClass: 'text-sky-400',
  },
  manufacturing: {
    frameClass: 'bg-orange-500/12 border-orange-500/30',
    iconClass: 'text-orange-400',
  },
  transportation: {
    frameClass: 'bg-violet-500/12 border-violet-500/30',
    iconClass: 'text-violet-400',
  },
  finance: {
    frameClass: 'bg-emerald-500/12 border-emerald-500/30',
    iconClass: 'text-emerald-400',
  },
  entertainment: {
    frameClass: 'bg-pink-500/12 border-pink-500/30',
    iconClass: 'text-pink-400',
  },
  retail: {
    frameClass: 'bg-teal-500/12 border-teal-500/30',
    iconClass: 'text-teal-400',
  },
  healthcare: {
    frameClass: 'bg-rose-500/12 border-rose-500/30',
    iconClass: 'text-rose-400',
  },
  energy: {
    frameClass: 'bg-yellow-500/12 border-yellow-500/30',
    iconClass: 'text-yellow-400',
  },
};

export function getIndustryVisualStyle(industryId?: IndustryId): IndustryVisualStyle {
  if (!industryId) {
    return {
      frameClass: 'bg-slate-800/90 border-slate-700/60',
      iconClass: 'text-amber-400',
    };
  }
  return INDUSTRY_STYLES[industryId];
}

export function BusinessIcon({ iconKey, className = 'w-5 h-5' }: BusinessIconProps) {
  switch (iconKey) {
    case 'cup':
      return <CupSoda className={className} aria-hidden="true" />;
    case 'utensils':
      return <Utensils className={className} aria-hidden="true" />;
    case 'croissant':
      return <Croissant className={className} aria-hidden="true" />;
    case 'hotel':
      return <Hotel className={className} aria-hidden="true" />;
    case 'ship':
      return <Ship className={className} aria-hidden="true" />;
    case 'home':
      return <Home className={className} aria-hidden="true" />;
    case 'warehouse':
      return <Warehouse className={className} aria-hidden="true" />;
    case 'server':
      return <Server className={className} aria-hidden="true" />;
    case 'code':
      return <Code2 className={className} aria-hidden="true" />;
    case 'smartphone':
      return <Smartphone className={className} aria-hidden="true" />;
    case 'shield':
      return <Shield className={className} aria-hidden="true" />;
    case 'cpu':
      return <Cpu className={className} aria-hidden="true" />;
    case 'globe':
      return <Globe className={className} aria-hidden="true" />;
    case 'factory':
      return <Factory className={className} aria-hidden="true" />;
    case 'wrench':
      return <Wrench className={className} aria-hidden="true" />;
    case 'battery':
      return <BatteryCharging className={className} aria-hidden="true" />;
    case 'plane':
      return <Plane className={className} aria-hidden="true" />;
    case 'rocket':
      return <Rocket className={className} aria-hidden="true" />;
    case 'truck':
      return <Truck className={className} aria-hidden="true" />;
    case 'train':
      return <Train className={className} aria-hidden="true" />;
    case 'landmark':
      return <Landmark className={className} aria-hidden="true" />;
    case 'creditcard':
      return <CreditCard className={className} aria-hidden="true" />;
    case 'trending':
      return <TrendingUp className={className} aria-hidden="true" />;
    case 'gamepad':
      return <Gamepad2 className={className} aria-hidden="true" />;
    case 'mic':
      return <Mic className={className} aria-hidden="true" />;
    case 'music':
      return <Music className={className} aria-hidden="true" />;
    case 'tv':
      return <Tv className={className} aria-hidden="true" />;
    case 'trophy':
      return <Trophy className={className} aria-hidden="true" />;
    case 'store':
      return <Store className={className} aria-hidden="true" />;
    case 'heart':
      return <HeartPulse className={className} aria-hidden="true" />;
    case 'flask':
      return <FlaskConical className={className} aria-hidden="true" />;
    case 'sun':
      return <Sun className={className} aria-hidden="true" />;
    case 'wind':
      return <Wind className={className} aria-hidden="true" />;
    case 'newspaper':
      return <Newspaper className={className} aria-hidden="true" />;
    case 'car':
      return <Car className={className} aria-hidden="true" />;
    case 'pizza':
      return <Pizza className={className} aria-hidden="true" />;
    case 'coffee':
      return <Coffee className={className} aria-hidden="true" />;
    case 'laptop':
      return <Laptop className={className} aria-hidden="true" />;
    case 'building':
      return <Building2 className={className} aria-hidden="true" />;
    case 'film':
      return <Film className={className} aria-hidden="true" />;
    case 'zap':
      return <Zap className={className} aria-hidden="true" />;
    default:
      return <Building2 className={className} aria-hidden="true" />;
  }
}
