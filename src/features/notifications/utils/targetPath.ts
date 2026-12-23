import {
  canAccessMessageChannel,
  canAccessSection,
  getAvailablePortals,
  PORTAL_IDS,
  type PortalId,
  type SectionId,
} from '@/app/permissions/accessPolicy';
import type { Role } from '@/features/auth/store/authStore';

const ALLOWED_INSPECTION_SUBROUTES = new Set([
  'tracking',
  'permit',
  'pre-flight',
  'field-session',
  'post-flight',
  'evidence',
  'findings',
  'report',
  'audit',
  'review',
  'payout',
  'settlement',
]);

const SIMPLE_PORTAL_SECTIONS: readonly SectionId[] = [
  'assets',
  'dashboard',
  'contracts',
  'messages',
  'onboarding-reviews',
  'drone-registrations',
  'finance-history',
  'payout-settlements',
  'inspector-drones',
  'notifications',
  'settings',
];

/**
 * Validates untrusted notification target paths and resolves them safely into internal portal routes.
 * Supports both portal-relative paths (`/inspections/:id`) and portal-prefixed paths
 * (`/operations/inspections/:id`, `/manager/inspections/:id`, `/client/inspections/:id`).
 * External URLs, dangerous protocols, and routes not accessible by the user's role/portal are rejected.
 */
export function resolveSafeNotificationRoute(
  targetPath: string | null | undefined,
  currentPortal: PortalId | null | undefined,
  userRoles: readonly Role[],
): string | null {
  if (!targetPath || typeof targetPath !== 'string') {
    return null;
  }

  const trimmed = targetPath.trim();
  // Must start with '/' and not '//' (protocol-relative URL)
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) {
    return null;
  }

  // Reject URL protocols or javascript
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
    return null;
  }

  // Clean path (strip query/hash)
  const cleanPath = trimmed.split('?')[0]?.split('#')[0] ?? '';
  let segments = cleanPath.split('/').filter(Boolean);

  if (segments.length === 0) {
    return null;
  }

  const availablePortals = getAvailablePortals(userRoles);
  let targetPortal: PortalId | null = null;

  if (PORTAL_IDS.includes(segments[0] as PortalId)) {
    const explicitPortal = segments[0] as PortalId;
    if (!availablePortals.includes(explicitPortal)) {
      return null;
    }
    targetPortal = explicitPortal;
    segments = segments.slice(1);
    if (segments.length === 0) {
      return `/${targetPortal}/dashboard`;
    }
  } else {
    targetPortal =
      currentPortal && PORTAL_IDS.includes(currentPortal)
        ? currentPortal
        : (availablePortals[0] ?? null);
  }

  if (!targetPortal) {
    return null;
  }

  const [first, ...rest] = segments;

  if (first === 'inspections') {
    if (!canAccessSection(targetPortal, 'inspections', userRoles)) {
      return null;
    }
    if (rest.length === 0) {
      return `/${targetPortal}/inspections`;
    }
    const [inspectionId, subroute] = rest;
    if (!inspectionId || !/^[a-zA-Z0-9_-]+$/.test(inspectionId)) {
      return null;
    }
    if (subroute) {
      const normalizedSubroute = subroute === 'preparation' ? 'field-session' : subroute;
      if (!ALLOWED_INSPECTION_SUBROUTES.has(normalizedSubroute)) {
        return null;
      }
      if (
        (normalizedSubroute === 'audit' || normalizedSubroute === 'payout') &&
        targetPortal !== 'manager' &&
        targetPortal !== 'admin'
      ) {
        return `/${targetPortal}/inspections/${inspectionId}`;
      }
      if (
        (normalizedSubroute === 'review' || normalizedSubroute === 'settlement') &&
        targetPortal !== 'client' &&
        targetPortal !== 'manager' &&
        targetPortal !== 'admin'
      ) {
        return `/${targetPortal}/inspections/${inspectionId}`;
      }
      return `/${targetPortal}/inspections/${inspectionId}/${normalizedSubroute}`;
    }
    return `/${targetPortal}/inspections/${inspectionId}`;
  }

  if (first === 'reports') {
    if (!canAccessSection(targetPortal, 'reports', userRoles)) {
      return null;
    }
    if (rest.length === 0) {
      return `/${targetPortal}/reports`;
    }
    const reportId = rest[0];
    if (!reportId || !/^[a-zA-Z0-9_-]+$/.test(reportId)) {
      return null;
    }
    return `/${targetPortal}/reports/${reportId}`;
  }

  const normalizedFirst = first === 'finance-oversight' ? 'finance-history' : first;

  if (SIMPLE_PORTAL_SECTIONS.includes(normalizedFirst as SectionId)) {
    const section = normalizedFirst as SectionId;
    if (!canAccessSection(targetPortal, section, userRoles)) {
      return null;
    }
    if (section === 'contracts') {
      // Preserve only a validated service-request deep link; every other query param is dropped.
      const requestId = new URLSearchParams(trimmed.split('#')[0]?.split('?')[1] ?? '').get(
        'requestId',
      );
      if (requestId && /^[a-zA-Z0-9_-]+$/.test(requestId)) {
        return `/${targetPortal}/contracts?requestId=${requestId}`;
      }
    }
    if (section === 'dashboard') {
      const tab = new URLSearchParams(trimmed.split('#')[0]?.split('?')[1] ?? '').get('tab');
      if (tab && /^[a-zA-Z0-9_-]+$/.test(tab)) {
        return `/${targetPortal}/dashboard?tab=${tab}`;
      }
    }
    if (section === 'finance-history' || section === 'payout-settlements') {
      const params = new URLSearchParams(trimmed.split('#')[0]?.split('?')[1] ?? '');
      if (section === 'finance-history' && params.has('review')) {
        const reviews = params.getAll('review');
        const review = reviews[0];
        if (
          reviews.length !== 1 ||
          !review ||
          !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(review)
        ) {
          return null;
        }
        // A refund notification targets a single review, never a separate payment dialog.
        const query = new URLSearchParams();
        if (targetPortal === 'manager' || targetPortal === 'client') query.set('tab', 'refunds');
        query.set('review', review.toLowerCase());
        return `/${targetPortal}/finance-history?${query}`;
      }
      const nextParams = new URLSearchParams();
      const tab = params.get('tab');
      if (tab && /^[a-zA-Z0-9_-]+$/.test(tab)) {
        nextParams.set('tab', tab);
      }
      const occurrence = params.get('occurrence');
      if (occurrence && /^[a-zA-Z0-9_-]+$/.test(occurrence)) {
        nextParams.set('occurrence', occurrence);
      }
      const query = nextParams.toString();
      return query ? `/${targetPortal}/${section}?${query}` : `/${targetPortal}/${section}`;
    }
    if (section === 'messages') {
      const params = new URLSearchParams(trimmed.split('#')[0]?.split('?')[1] ?? '');
      const nextParams = new URLSearchParams();
      const channels = [
        ['requestId', 'requests'],
        ['inspectionId', 'inspections'],
        ['partnerRequestId', 'partners'],
      ] as const;
      const targets = channels.filter(([key]) => params.has(key));
      if (targets.length > 1) return null;
      const [key, channel] = targets[0] ?? [];
      if (key && channel) {
        const id = params.get(key);
        if (!id || !/^[a-zA-Z0-9_-]+$/.test(id) || !canAccessMessageChannel(targetPortal, channel, userRoles)) {
          return null;
        }
        nextParams.set(key, id);
      }
      if (params.has('inspectorId')) {
        const inspectorId = params.get('inspectorId');
        if (channel !== 'partners' || !inspectorId || !/^[a-zA-Z0-9_-]+$/.test(inspectorId)) return null;
        nextParams.set('inspectorId', inspectorId);
      }
      const query = nextParams.toString();
      return query ? `/${targetPortal}/messages?${query}` : `/${targetPortal}/messages`;
    }
    return `/${targetPortal}/${section}`;
  }

  if (first === 'partner-onboarding') {
    if (!userRoles.includes('INSPECTOR')) {
      return null;
    }
    return `/${targetPortal}/partner-onboarding`;
  }

  if (first === 'onboarding-reviews') {
    if (!canAccessSection(targetPortal, 'onboarding-reviews', userRoles)) {
      return null;
    }
    return `/${targetPortal}/onboarding-reviews`;
  }

  return null;
}
