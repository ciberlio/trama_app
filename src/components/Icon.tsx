import React from 'react';

interface IconProps {
  name: string;
  className?: string;
}

const SVG_BASE: React.SVGProps<SVGSVGElement> = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
};

export function Icon({ name, className = 'w-4 h-4' }: IconProps) {
  const cls = `inline-block shrink-0 ${className}`;

  switch (name) {
    case 'add':
      return (
        <svg {...SVG_BASE} className={cls}>
          <path d="M12 5v14M5 12h14" />
        </svg>
      );
    case 'remove':
      return (
        <svg {...SVG_BASE} className={cls}>
          <path d="M5 12h14" />
        </svg>
      );
    case 'add_circle':
      return (
        <svg {...SVG_BASE} className={cls}>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 8v8M8 12h8" />
        </svg>
      );
    case 'arrow_back':
      return (
        <svg {...SVG_BASE} className={cls}>
          <path d="M19 12H5M12 19l-7-7 7-7" />
        </svg>
      );
    case 'arrow_forward':
      return (
        <svg {...SVG_BASE} className={cls}>
          <path d="M5 12h14M12 5l7 7-7 7" />
        </svg>
      );
    case 'chevron_left':
      return (
        <svg {...SVG_BASE} className={cls}>
          <path d="M15 18l-6-6 6-6" />
        </svg>
      );
    case 'chevron_right':
      return (
        <svg {...SVG_BASE} className={cls}>
          <path d="M9 18l6-6-6-6" />
        </svg>
      );
    case 'expand_less':
      return (
        <svg {...SVG_BASE} className={cls}>
          <path d="M18 15l-6-6-6 6" />
        </svg>
      );
    case 'expand_more':
      return (
        <svg {...SVG_BASE} className={cls}>
          <path d="M6 9l6 6 6-6" />
        </svg>
      );
    case 'close':
      return (
        <svg {...SVG_BASE} className={cls}>
          <path d="M18 6L6 18M6 6l12 12" />
        </svg>
      );
    case 'menu':
      return (
        <svg {...SVG_BASE} className={cls}>
          <path d="M4 7h16M4 12h16M4 17h16" />
        </svg>
      );
    case 'more_horiz':
      return (
        <svg {...SVG_BASE} className={cls}>
          <circle cx="5" cy="12" r="1.5" fill="currentColor" stroke="none" />
          <circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none" />
          <circle cx="19" cy="12" r="1.5" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'check':
      return (
        <svg {...SVG_BASE} className={cls}>
          <path d="M5 13l4 4L19 7" />
        </svg>
      );
    case 'check_circle':
      return (
        <svg {...SVG_BASE} className={cls}>
          <circle cx="12" cy="12" r="9" />
          <path d="M8.5 12.5l2.5 2.5 4.5-5" />
        </svg>
      );
    case 'checklist':
      return (
        <svg {...SVG_BASE} className={cls}>
          <path d="M4 7l2 2 3-3M12 7h8M4 17l2 2 3-3M12 17h8M4 12h2M12 12h8" />
        </svg>
      );
    case 'hub':
      return (
        <svg {...SVG_BASE} className={cls}>
          <circle cx="12" cy="12" r="2.5" />
          <circle cx="5" cy="6" r="2" />
          <circle cx="19" cy="6" r="2" />
          <circle cx="5" cy="18" r="2" />
          <circle cx="19" cy="18" r="2" />
          <path d="M6.7 7.3L10 10.2M17.3 7.3L14 10.2M6.7 16.7L10 13.8M17.3 16.7L14 13.8" />
        </svg>
      );
    case 'dashboard':
      return (
        <svg {...SVG_BASE} className={cls}>
          <rect x="3" y="3" width="8" height="10" rx="2" />
          <rect x="13" y="3" width="8" height="6" rx="2" />
          <rect x="13" y="11" width="8" height="10" rx="2" />
          <rect x="3" y="15" width="8" height="6" rx="2" />
        </svg>
      );
    case 'grid_view':
      return (
        <svg {...SVG_BASE} className={cls}>
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" />
        </svg>
      );
    case 'view_list':
      return (
        <svg {...SVG_BASE} className={cls}>
          <path d="M4 6h16M4 12h16M4 18h16" />
        </svg>
      );
    case 'description':
      return (
        <svg {...SVG_BASE} className={cls}>
          <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
          <path d="M14 3v5h5M9 13h6M9 17h4" />
        </svg>
      );
    case 'table_chart':
      return (
        <svg {...SVG_BASE} className={cls}>
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <path d="M3 10h18M9 10v10M15 10v10" />
        </svg>
      );
    case 'view_kanban':
      return (
        <svg {...SVG_BASE} className={cls}>
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <path d="M9 8v8M15 8v5" />
        </svg>
      );
    case 'calendar_view_week':
      return (
        <svg {...SVG_BASE} className={cls}>
          <rect x="3" y="5" width="18" height="14" rx="2" />
          <path d="M7 9h6M10 13h7M8 17h5" />
        </svg>
      );
    case 'calendar_month':
      return (
        <svg {...SVG_BASE} className={cls}>
          <rect x="3" y="5" width="18" height="16" rx="2" />
          <path d="M16 3v4M8 3v4M3 10h18" />
        </svg>
      );
    case 'slideshow':
      return (
        <svg {...SVG_BASE} className={cls}>
          <rect x="3" y="4" width="18" height="14" rx="2" />
          <path d="M10 9l5 2.5-5 2.5V9z" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'timer':
      return (
        <svg {...SVG_BASE} className={cls}>
          <circle cx="12" cy="13" r="8" />
          <path d="M12 9v4l2.5 1.5M9 2h6" />
        </svg>
      );
    case 'calculate':
      return (
        <svg {...SVG_BASE} className={cls}>
          <rect x="5" y="3" width="14" height="18" rx="2" />
          <path d="M8 7h8M8 12h2M12 12h2M16 12h0M8 16h2M12 16h2M16 16h0" />
        </svg>
      );
    case 'visibility':
      return (
        <svg {...SVG_BASE} className={cls}>
          <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6z" />
          <circle cx="12" cy="12" r="2.5" />
        </svg>
      );
    case 'code':
      return (
        <svg {...SVG_BASE} className={cls}>
          <path d="M8 7l-5 5 5 5M16 7l5 5-5 5M13.5 5l-3 14" />
        </svg>
      );
    case 'code_blocks':
      return (
        <svg {...SVG_BASE} className={cls}>
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <path d="M9 9l-3 3 3 3M15 9l3 3-3 3" />
        </svg>
      );
    case 'open_in_full':
      return (
        <svg {...SVG_BASE} className={cls}>
          <path d="M15 4h5v5M9 20H4v-5M20 4l-6 6M4 20l6-6" />
        </svg>
      );
    case 'close_fullscreen':
      return (
        <svg {...SVG_BASE} className={cls}>
          <path d="M4 14h6v6M20 10h-6V4M14 10l6-6M10 14l-6 6" />
        </svg>
      );
    case 'save':
      return (
        <svg {...SVG_BASE} className={cls}>
          <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" />
          <path d="M17 21v-8H7v8M7 3v5h8" />
        </svg>
      );
    case 'refresh':
      return (
        <svg {...SVG_BASE} className={cls}>
          <path d="M21 12a9 9 0 1 1-2.64-6.36" />
          <path d="M21 3v6h-6" />
        </svg>
      );
    case 'restart_alt':
      return (
        <svg {...SVG_BASE} className={cls}>
          <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
          <path d="M3 3v5h5" />
        </svg>
      );
    case 'open_in_browser':
    case 'open_in_new':
      return (
        <svg {...SVG_BASE} className={cls}>
          <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
          <path d="M15 3h6v6M10 14L21 3" />
        </svg>
      );
    case 'terminal':
      return (
        <svg {...SVG_BASE} className={cls}>
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <path d="M7 9l3 3-3 3M13 15h4" />
        </svg>
      );
    case 'delete':
      return (
        <svg {...SVG_BASE} className={cls}>
          <path d="M3 6h18M8 6V4h8v2M6 6l1 14a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-14" />
        </svg>
      );
    case 'delete_forever':
      return (
        <svg {...SVG_BASE} className={cls}>
          <path d="M3 6h18M8 6V4h8v2M6 6l1 14a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-14M10 11l4 4M14 11l-4 4" />
        </svg>
      );
    case 'restore_from_trash':
      return (
        <svg {...SVG_BASE} className={cls}>
          <path d="M3 6h18M6 6l1 14a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-14M12 17v-6M9 14l3-3 3 3" />
        </svg>
      );
    case 'gesture':
      return (
        <svg {...SVG_BASE} className={cls}>
          <path d="M4 17c3-6 5-10 8-10s3 8 6 8 2-4 2-4" />
        </svg>
      );
    case 'ink_eraser':
      return (
        <svg {...SVG_BASE} className={cls}>
          <path d="M7 20h13M4 15l7-7a2 2 0 0 1 2.8 0l4.2 4.2a2 2 0 0 1 0 2.8L13 20H7l-3-3a1.4 1.4 0 0 1 0-2z" />
        </svg>
      );
    case 'widgets':
      return (
        <svg {...SVG_BASE} className={cls}>
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" />
          <path d="M17.5 3L21 6.5 17.5 10 14 6.5z" />
        </svg>
      );
    case 'center_focus_strong':
      return (
        <svg {...SVG_BASE} className={cls}>
          <path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      );
    case 'note_add':
      return (
        <svg {...SVG_BASE} className={cls}>
          <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
          <path d="M12 11v6M9 14h6" />
        </svg>
      );
    case 'link':
      return (
        <svg {...SVG_BASE} className={cls}>
          <path d="M10 13a5 5 0 0 0 7.5.5l2-2a5 5 0 0 0-7-7l-1.5 1.5" />
          <path d="M14 11a5 5 0 0 0-7.5-.5l-2 2a5 5 0 0 0 7 7l1.5-1.5" />
        </svg>
      );
    case 'search':
      return (
        <svg {...SVG_BASE} className={cls}>
          <circle cx="11" cy="11" r="7" />
          <path d="M20 20l-3.5-3.5" />
        </svg>
      );
    case 'history':
      return (
        <svg {...SVG_BASE} className={cls}>
          <path d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l3 2" />
        </svg>
      );
    case 'schedule':
      return (
        <svg {...SVG_BASE} className={cls}>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 2" />
        </svg>
      );
    case 'edit':
      return (
        <svg {...SVG_BASE} className={cls}>
          <path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" />
        </svg>
      );
    case 'edit_note':
      return (
        <svg {...SVG_BASE} className={cls}>
          <path d="M4 6h12M4 11h8M4 16h6M16 14l4-4 2 2-4 4-3 1z" />
        </svg>
      );
    case 'database':
      return (
        <svg {...SVG_BASE} className={cls}>
          <ellipse cx="12" cy="5" rx="8" ry="3" />
          <path d="M4 5v14c0 1.66 3.58 3 8 3s8-1.34 8-3V5" />
          <path d="M4 12c0 1.66 3.58 3 8 3s8-1.34 8-3" />
        </svg>
      );
    case 'bookmarks':
      return (
        <svg {...SVG_BASE} className={cls}>
          <path d="M7 4h10a1 1 0 0 1 1 1v16l-6-4-6 4V5a1 1 0 0 1 1-1z" />
        </svg>
      );
    case 'folder_open':
      return (
        <svg {...SVG_BASE} className={cls}>
          <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v1H3z" />
          <path d="M3 10h18l-1.5 8a2 2 0 0 1-2 1.5H6.5a2 2 0 0 1-2-1.5z" />
        </svg>
      );
    case 'create_new_folder':
      return (
        <svg {...SVG_BASE} className={cls}>
          <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
          <path d="M12 11v6M9 14h6" />
        </svg>
      );
    case 'inventory_2':
      return (
        <svg {...SVG_BASE} className={cls}>
          <rect x="3" y="4" width="18" height="4" rx="1" />
          <path d="M5 8v11a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8M10 12h4" />
        </svg>
      );
    case 'content_copy':
      return (
        <svg {...SVG_BASE} className={cls}>
          <rect x="9" y="9" width="11" height="11" rx="2" />
          <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
        </svg>
      );
    case 'star':
      return (
        <svg {...SVG_BASE} className={cls} fill="currentColor">
          <path d="M12 3l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9z" />
        </svg>
      );
    case 'star_outline':
      return (
        <svg {...SVG_BASE} className={cls}>
          <path d="M12 3l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9z" />
        </svg>
      );
    case 'bolt':
      return (
        <svg {...SVG_BASE} className={cls}>
          <path d="M13 2L4 14h7l-1 8 9-12h-7z" />
        </svg>
      );
    case 'layers':
      return (
        <svg {...SVG_BASE} className={cls}>
          <path d="M12 3l9 4.5-9 4.5-9-4.5zM3 12l9 4.5 9-4.5M3 16.5l9 4.5 9-4.5" />
        </svg>
      );
    case 'dock_to_left':
      return (
        <svg {...SVG_BASE} className={cls}>
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <path d="M9 4v16" />
        </svg>
      );
    case 'tune':
      return (
        <svg {...SVG_BASE} className={cls}>
          <path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6" />
        </svg>
      );
    case 'push_pin':
      return (
        <svg {...SVG_BASE} className={cls}>
          <path d="M12 17v5M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z" />
        </svg>
      );
    case 'palette':
      return (
        <svg {...SVG_BASE} className={cls}>
          <circle cx="13.5" cy="6.5" r=".5" fill="currentColor" />
          <circle cx="17.5" cy="10.5" r=".5" fill="currentColor" />
          <circle cx="8.5" cy="7.5" r=".5" fill="currentColor" />
          <circle cx="6.5" cy="12.5" r=".5" fill="currentColor" />
          <path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.93 0 1.65-.75 1.65-1.69 0-.44-.18-.84-.44-1.12-.29-.29-.44-.66-.44-1.13a1.64 1.64 0 0 1 1.67-1.67h2c3.05 0 5.55-2.5 5.55-5.55C21.97 6.02 17.46 2 12 2z" />
        </svg>
      );
    case 'image':
      return (
        <svg {...SVG_BASE} className={cls}>
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <circle cx="8.5" cy="9.5" r="1.5" />
          <path d="M21 16l-5-5L5 20" />
        </svg>
      );
    case 'label':
      return (
        <svg {...SVG_BASE} className={cls}>
          <path d="M12 2H2v10l9.29 9.29c.94.94 2.48.94 3.42 0l6.58-6.58c.94-.94.94-2.48 0-3.42L12 2z" />
          <circle cx="7" cy="7" r="1" fill="currentColor" />
        </svg>
      );
    case 'unfold_less':
      return (
        <svg {...SVG_BASE} className={cls}>
          <path d="M7 15l5-5 5 5M7 5l5 5 5-5" />
        </svg>
      );
    case 'download':
      return (
        <svg {...SVG_BASE} className={cls}>
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3" />
        </svg>
      );
    case 'account_tree':
      return (
        <svg {...SVG_BASE} className={cls}>
          <rect x="3" y="4" width="6" height="5" rx="1" />
          <rect x="15" y="4" width="6" height="5" rx="1" />
          <rect x="15" y="15" width="6" height="5" rx="1" />
          <path d="M9 6.5h6M12 6.5v11h3" />
        </svg>
      );
    case 'bookmark':
      return (
        <svg {...SVG_BASE} className={cls}>
          <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
        </svg>
      );
    case 'content_paste':
      return (
        <svg {...SVG_BASE} className={cls}>
          <rect x="8" y="2" width="8" height="4" rx="1" />
          <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
        </svg>
      );
    case 'grid_on':
      return (
        <svg {...SVG_BASE} className={cls}>
          <path d="M4 9h16M4 15h16M10 3L8 21M16 3l-2 18" />
        </svg>
      );
    case 'home':
      return (
        <svg {...SVG_BASE} className={cls}>
          <path d="M3 10l9-7 9 7v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
          <path d="M9 22V12h6v10" />
        </svg>
      );
    case 'add_photo_alternate':
      return (
        <svg {...SVG_BASE} className={cls}>
          <rect x="3" y="5" width="15" height="14" rx="2" />
          <circle cx="8.5" cy="10" r="1.5" />
          <path d="M21 15l-4-4-7 7" />
          <path d="M19 3v4M17 5h4" />
        </svg>
      );
    case 'video_file':
      return (
        <svg {...SVG_BASE} className={cls}>
          <rect x="3" y="5" width="18" height="14" rx="2" />
          <path d="M10 9.5l5 2.5-5 2.5z" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'picture_as_pdf':
      return (
        <svg {...SVG_BASE} className={cls}>
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <path d="M14 2v6h6M8 15h8M8 11h4" />
        </svg>
      );
    case 'view_in_ar':
      return (
        <svg {...SVG_BASE} className={cls}>
          <path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z" />
          <path d="M12 12l8-4.5M12 12v9M12 12L4 7.5" />
        </svg>
      );
    case 'language':
      return (
        <svg {...SVG_BASE} className={cls}>
          <circle cx="12" cy="12" r="9" />
          <path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
        </svg>
      );
    case 'visibility_off':
      return (
        <svg {...SVG_BASE} className={cls}>
          <path d="M17.94 17.94A10.94 10.94 0 0 1 12 18c-6.5 0-10-6-10-6a18.5 18.5 0 0 1 5.06-5.94M9.9 4.24A10.8 10.8 0 0 1 12 4c6.5 0 10 6 10 6a18.5 18.5 0 0 1-2.16 3.19" />
          <path d="M1 1l22 22" />
        </svg>
      );
    case 'undo':
      return (
        <svg {...SVG_BASE} className={cls}>
          <path d="M9 14L4 9l5-5" />
          <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
        </svg>
      );
    case 'redo':
      return (
        <svg {...SVG_BASE} className={cls}>
          <path d="M15 14l5-5-5-5" />
          <path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13" />
        </svg>
      );
    case 'comment':
      return (
        <svg {...SVG_BASE} className={cls}>
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
        </svg>
      );
    default:
      return (
        <svg {...SVG_BASE} className={cls}>
          <circle cx="12" cy="12" r="4" />
        </svg>
      );
  }
}
