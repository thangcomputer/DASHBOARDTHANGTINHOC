'use client';

import {
  ArrowCounterClockwise,
  ArrowLeft,
  ArrowRight,
  ArrowSquareOut,
  ArrowUp,
  BookOpen,
  Briefcase,
  CalendarBlank,
  Camera,
  CaretDown,
  CaretLeft,
  CaretRight,
  Certificate,
  ChatCircleDots,
  CheckCircle,
  CircleNotch,
  Clock,
  Code,
  Database,
  Desktop,
  EnvelopeSimple,
  Exam,
  Fire,
  GameController,
  Globe,
  GraduationCap,
  Headset,
  Laptop,
  Layout,
  Lightbulb,
  List,
  Lock,
  MagnifyingGlass,
  Medal,
  PaperPlaneTilt,
  Pause,
  PhoneCall,
  Play,
  PlayCircle,
  PresentationChart,
  Question,
  Quotes,
  Rocket,
  SealCheck,
  ShareNetwork,
  ShieldCheck,
  Sparkle,
  Stack,
  Star,
  Student,
  Tag,
  Target,
  Trophy,
  User,
  UserPlus,
  UsersThree,
  X,
} from '@phosphor-icons/react';

const PHOSPHOR_MAP = {
  ArrowCounterClockwise,
  ArrowLeft,
  ArrowRight,
  ArrowSquareOut,
  ArrowUp,
  BookOpen,
  Briefcase,
  CalendarBlank,
  Camera,
  CaretDown,
  CaretLeft,
  CaretRight,
  Certificate,
  ChatCircleDots,
  CheckCircle,
  CircleNotch,
  Clock,
  Code,
  Database,
  Desktop,
  EnvelopeSimple,
  Exam,
  Fire,
  GameController,
  Globe,
  GraduationCap,
  Headset,
  Laptop,
  Layout,
  Lightbulb,
  List,
  Lock,
  MagnifyingGlass,
  Medal,
  PaperPlaneTilt,
  Pause,
  PhoneCall,
  Play,
  PlayCircle,
  PresentationChart,
  Question,
  Quotes,
  Rocket,
  SealCheck,
  ShareNetwork,
  ShieldCheck,
  Sparkle,
  Stack,
  Star,
  Student,
  Tag,
  Target,
  Trophy,
  User,
  UserPlus,
  UsersThree,
  X,
};

const BOX_SIZE_CLASSES = {
  sm: 'w-10 h-10',
  md: 'w-11 h-11',
  lg: 'w-14 h-14',
};

/**
 * Hộp chứa icon thống nhất của hệ sinh thái GiaSuTinHoc24h (.dew-icon-box).
 */
export function DewIconBox({ size = 'md', className = '', children, ...rest }) {
  const sizeClass = BOX_SIZE_CLASSES[size] || BOX_SIZE_CLASSES.md;
  return (
    <span
      aria-hidden="true"
      className={`dew-icon-box ${sizeClass} ${className}`.trim()}
      {...rest}
    >
      {children}
    </span>
  );
}

/**
 * Component hiển thị icon chuẩn hóa dùng chung toàn hệ sinh thái GiaSuTinHoc24h:
 * Icon Phosphor (legacy). Product UI GiaSuTinHoc24h dùng Lucide - không render fluent-emoji.
 */
export function DewIcon({
  name,
  size = 20,
  weight = 'regular',
  color,
  className = '',
  label,
  style,
  ...rest
}) {
  const Component = PHOSPHOR_MAP[name] || Sparkle;
  return (
    <Component
      size={size}
      weight={weight}
      color={color}
      className={`shrink-0 ${className}`.trim()}
      style={style}
      aria-hidden={label ? undefined : true}
      aria-label={label || undefined}
      {...rest}
    />
  );
}

export default DewIcon;
