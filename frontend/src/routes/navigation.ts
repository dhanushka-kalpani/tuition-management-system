import {
  BarChart3,
  BookOpen,
  CalendarCheck,
  CalendarDays,
  ClipboardList,
  CreditCard,
  FileBarChart,
  GraduationCap,
  LayoutDashboard,
  MessageSquare,
  Settings,
  UserCircle,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { Role } from '@/types/api';

export interface NavItem {
  label: string;
  to: string;
  icon: LucideIcon;
  /** Shows the unread-messages badge. */
  badge?: 'messages';
}

export interface NavSection {
  title?: string;
  items: NavItem[];
}

/** Sidebar menus – each role gets its own navigation. */
export const NAVIGATION: Record<Role, NavSection[]> = {
  teacher: [
    { items: [{ label: 'Dashboard', to: '/teacher', icon: LayoutDashboard }] },
    {
      title: 'Teaching',
      items: [
        { label: 'Students', to: '/teacher/students', icon: Users },
        { label: 'Academics', to: '/teacher/academics', icon: GraduationCap },
        { label: 'Attendance', to: '/teacher/attendance', icon: CalendarCheck },
        { label: 'Assignments', to: '/teacher/assignments', icon: ClipboardList },
        { label: 'Resources', to: '/teacher/resources', icon: BookOpen },
        { label: 'Schedule', to: '/teacher/schedule', icon: CalendarDays },
      ],
    },
    {
      title: 'Administration',
      items: [
        { label: 'Messages', to: '/teacher/messages', icon: MessageSquare, badge: 'messages' },
        { label: 'Payments', to: '/teacher/payments', icon: CreditCard },
        { label: 'Reports', to: '/teacher/reports', icon: FileBarChart },
        { label: 'Settings', to: '/teacher/settings', icon: Settings },
      ],
    },
  ],
  student: [
    { items: [{ label: 'Dashboard', to: '/student', icon: LayoutDashboard }] },
    {
      title: 'Learning',
      items: [
        { label: 'My Progress', to: '/student/performance', icon: BarChart3 },
        { label: 'Attendance', to: '/student/attendance', icon: CalendarCheck },
        { label: 'Assignments', to: '/student/assignments', icon: ClipboardList },
        { label: 'Resources', to: '/student/resources', icon: BookOpen },
        { label: 'Schedule', to: '/student/schedule', icon: CalendarDays },
      ],
    },
    {
      title: 'Account',
      items: [
        { label: 'Messages', to: '/student/messages', icon: MessageSquare, badge: 'messages' },
        { label: 'Payments', to: '/student/payments', icon: CreditCard },
        { label: 'Reports', to: '/student/reports', icon: FileBarChart },
        { label: 'Profile', to: '/student/profile', icon: UserCircle },
      ],
    },
  ],
};
