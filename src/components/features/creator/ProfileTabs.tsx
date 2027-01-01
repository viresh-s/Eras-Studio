'use client';

import { useState } from 'react';
import Link from 'next/link';
import ArtworkGridCard from '@/components/features/creator/ArtworkGridCard';
import { CollectionItem } from '@/actions/collectionActions';
import { recordCollectionView } from '@/actions/metricsActions';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Calendar,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Folder,
  Globe,
  Heart,
  Layers,
  MapPin,
  Palette,
  Pencil,
  Quote,
} from 'lucide-react';

interface CreatorArtwork {
  id: string;
  title: string;
  image_url: string;
  art_type: string;
  artist_name?: string;
  year?: string | null;
  price?: number | null;
  price_visibility?: string | null;
  status: string;
  is_published?: boolean;
  collection_id?: string | null;
  collection?: string | null;
}

interface CreatorProfileData {
  id: string;
  full_name: string;
  primary_medium?: string | null;
  location_city?: string | null;
  location_country?: string | null;
  created_at?: string | null;
  artist_statement?: string | null;
  about_me?: string | null;
  awards?: string | null;
  art_forms?: string | string[] | null;
  portfolio_url?: string | null;
  other_links?: string | null;
  social_links?: {
    instagram?: string;
    website?: string;
    twitter?: string;
    [key: string]: string | undefined;
  } | null;
  artist_bio_file_url?: string | null;
  cv_file_url?: string | null;
  artist_statement_file_url?: string | null;
  short_portfolio_file_url?: string | null;
  long_portfolio_file_url?: string | null;
  top_artworks_drive_url?: string | null;
}

interface ProfileTabsProps {
  artworks: CreatorArtwork[];
  profile: CreatorProfileData;
  collections?: CollectionItem[];
  isOwner?: boolean;
  currentUserId?: string;
}

function getSafeHttpUrl(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || /^(n\/a|na|none|nil|-+|\.+)$/i.test(trimmed)) return null;

  const candidate = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : trimmed.includes(':')
      ? ''
      : `https://${trimmed}`;

  if (!candidate) return null;

  try {
    const parsed = new URL(candidate);
    const host = parsed.hostname.toLowerCase();
    const isValidHost = host.includes('.') || host === 'localhost';
    if ((parsed.protocol === 'http:' || parsed.protocol === 'https:') && isValidHost) {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

function cleanDisplayUrl(url?: string | null): string {
  if (!url) return '';
  return url.trim().replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '');
}

type SocialBrand = 'instagram' | 'linkedin' | 'x' | 'facebook' | 'youtube' | 'behance' | 'website' | 'link';

function detectSocialBrand(url: string, fallback: SocialBrand = 'link'): SocialBrand {
  try {
    const host = new URL(url).hostname.toLowerCase();
    if (host.includes('instagram.com')) return 'instagram';
    if (host.includes('linkedin.com')) return 'linkedin';
    if (host === 'x.com' || host.endsWith('.x.com') || host.includes('twitter.com')) return 'x';
    if (host.includes('facebook.com') || host.includes('fb.com')) return 'facebook';
    if (host.includes('youtube.com') || host.includes('youtu.be')) return 'youtube';
    if (host.includes('behance.net')) return 'behance';
  } catch {
    return fallback;
  }
  return fallback;
}

function buildNamedSocialHref(raw: string | undefined, baseOrigin: string, prefixPath = ''): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (/^https?:\/\//i.test(trimmed)) {
    return getSafeHttpUrl(trimmed);
  }

  const host = cleanDisplayUrl(baseOrigin);
  if (trimmed.toLowerCase().includes(host)) {
    return getSafeHttpUrl(trimmed);
  }

  const cleaned = trimmed.replace(/^@/, '').replace(/^\/+/, '');
  if (!cleaned) return null;
  const normalizedPath = prefixPath && !cleaned.startsWith(`${prefixPath}/`)
    ? `${prefixPath}/${encodeURIComponent(cleaned)}`
    : cleaned.split('/').map(encodeURIComponent).join('/');
  return `${baseOrigin}/${normalizedPath}`;
}

function SocialBrandLogo({ brand }: { brand: SocialBrand }) {
  switch (brand) {
    case 'instagram':
      return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
          <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
          <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
        </svg>
      );
    case 'linkedin':
      return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M19 3A2 2 0 0 1 21 5V19A2 2 0 0 1 19 21H5A2 2 0 0 1 3 19V5A2 2 0 0 1 5 3H19M18.5 18.5V13.2A3.26 3.26 0 0 0 15.24 9.94C14.39 9.94 13.4 10.46 12.92 11.24V10.13H10.13V18.5H12.92V13.57C12.92 12.8 13.54 12.17 14.31 12.17A1.4 1.4 0 0 1 15.71 13.57V18.5H18.5M6.88 8.56A1.68 1.68 0 0 0 8.56 6.88C8.56 5.95 7.81 5.19 6.88 5.19A1.69 1.69 0 0 0 5.19 6.88C5.19 7.81 5.95 8.56 6.88 8.56M8.27 18.5V10.13H5.5V18.5H8.27Z" />
        </svg>
      );
    case 'x':
      return (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
      );
    case 'facebook':
      return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M22 12c0-5.523-4.477-10-10-10S2 6.477 2 12c0 4.991 3.657 9.128 8.438 9.878v-6.987h-2.54V12h2.54V9.797c0-2.506 1.492-3.89 3.777-3.89 1.094 0 2.238.195 2.238.195v2.46h-1.26c-1.243 0-1.63.771-1.63 1.562V12h2.773l-.443 2.89h-2.33v6.988C18.343 21.128 22 16.991 22 12z" />
        </svg>
      );
    case 'youtube':
      return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
        </svg>
      );
    case 'behance':
      return (
        <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M8.228 15.01h-2.228v-2.01h2.261c1.878 0 2.003 2.01-.033 2.01zm6.758-2.677h3.018c-.117-1.715-2.73-1.977-3.018 0zm-6.804-3.333h-2.182v2h2.389c1.673 0 1.937-2-.207-2zm15.818-4v14c0 2.761-2.238 5-5 5h-14c-2.762 0-5-2.239-5-5v-14c0-2.761 2.238-5 5-5h14c2.762 0 5 2.239 5 5zm-10 3h5v-1h-5v1zm-3.552 3.618c1.907-.974 1.837-4.55-1.813-4.604h-4.635v9.978h4.311c4.522 0 4.445-4.534 2.137-5.374zm9.487.602c-.274-1.763-1.528-2.95-3.583-2.95-2.094 0-3.352 1.34-3.352 3.947 0 2.631 1.367 3.783 3.416 3.783s3.106-1.135 3.4-2h-2.111c-.736.855-2.893.521-2.767-1.353h5.06c.01-.634-.012-1.089-.063-1.427z" />
        </svg>
      );
    case 'website':
      return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path d="M3.6 9h16.8" />
          <path d="M3.6 15h16.8" />
          <path d="M12 3a14 14 0 0 1 0 18" />
          <path d="M12 3a14 14 0 0 0 0 18" />
        </svg>
      );
    case 'link':
    default:
      return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
          <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
        </svg>
      );
  }
}

export default function ProfileTabs({
  artworks,
  profile,
  collections = [],
  isOwner = false,
}: ProfileTabsProps) {
  const [activeTab, setActiveTab] = useState<'works' | 'collection' | 'about'>('works');
  const [selectedCollection, setSelectedCollection] = useState<CollectionItem | null>(null);

  const tabs: { id: 'works' | 'collection' | 'about'; label: string; count?: number }[] = [
    { id: 'works', label: 'Selected Works', count: artworks.length },
    { id: 'collection', label: 'Collections', count: collections.length },
    { id: 'about', label: 'About' },
  ];

  const awardsList: string[] = profile.awards
    ? profile.awards
        .split(/\r?\n|;/)
        .map((item) => item.replace(/^[•\-\*]\s*/, '').trim())
        .filter((item) => item.length > 0 && !/^(n\/a|na|none|nil|-+|\.+)$/i.test(item))
    : [];

  const artFormsList: string[] = Array.isArray(profile.art_forms)
    ? profile.art_forms.filter(Boolean)
    : typeof profile.art_forms === 'string'
      ? profile.art_forms
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : [];

  const socialLinksList: { brand: SocialBrand; href: string; label: string; title: string }[] = [];
  const seenHrefs = new Set<string>();

  const pushSocialLink = (brand: SocialBrand, href: string | null, label: string, title?: string) => {
    if (!href || seenHrefs.has(href)) return;
    seenHrefs.add(href);
    socialLinksList.push({ brand, href, label, title: title || label });
  };

  pushSocialLink(
    'instagram',
    buildNamedSocialHref(profile.social_links?.instagram, 'https://instagram.com'),
    'Instagram',
    profile.social_links?.instagram ? cleanDisplayUrl(profile.social_links.instagram) : 'Instagram'
  );
  pushSocialLink(
    'linkedin',
    buildNamedSocialHref(profile.social_links?.linkedin, 'https://linkedin.com', 'in'),
    'LinkedIn'
  );
  pushSocialLink(
    'x',
    buildNamedSocialHref(profile.social_links?.twitter, 'https://x.com'),
    'X'
  );
  pushSocialLink(
    'facebook',
    buildNamedSocialHref(profile.social_links?.facebook, 'https://facebook.com'),
    'Facebook'
  );

  const websiteHref = getSafeHttpUrl(profile.portfolio_url || profile.social_links?.website);
  pushSocialLink(
    websiteHref ? detectSocialBrand(websiteHref, 'website') : 'website',
    websiteHref,
    'Website',
    websiteHref ? cleanDisplayUrl(websiteHref) : 'Website'
  );

  if (profile.other_links) {
    profile.other_links
      .split(/[,\n]/)
      .map((l) => l.trim())
      .filter(Boolean)
      .forEach((raw) => {
        const href = getSafeHttpUrl(raw);
        if (!href) return;
        const brand = detectSocialBrand(href, 'link');
        pushSocialLink(brand, href, cleanDisplayUrl(href) || 'External link', cleanDisplayUrl(href));
      });
  }

  const dossierDocuments: {
    id: string;
    title: string;
    subtitle: string;
    href: string;
    isExternalDrive?: boolean;
  }[] = [
    {
      id: 'cv',
      title: 'Curriculum Vitae',
      subtitle: 'Official Artist CV',
      href: getSafeHttpUrl(profile.cv_file_url) || '',
    },
    {
      id: 'bio',
      title: 'Artist Biography',
      subtitle: 'Studio Bio Document',
      href: getSafeHttpUrl(profile.artist_bio_file_url) || '',
    },
    {
      id: 'statement',
      title: 'Artist Statement',
      subtitle: 'Practice & Methodology',
      href: getSafeHttpUrl(profile.artist_statement_file_url) || '',
    },
    {
      id: 'short_portfolio',
      title: 'Selected Works Catalog',
      subtitle: 'Short Portfolio PDF',
      href: getSafeHttpUrl(profile.short_portfolio_file_url) || '',
    },
    {
      id: 'long_portfolio',
      title: 'Monograph / Dossier',
      subtitle: 'Comprehensive Archive',
      href: getSafeHttpUrl(profile.long_portfolio_file_url) || '',
    },
    {
      id: 'drive_archive',
      title: 'External Gallery Archive',
      subtitle: 'Curated Portfolio Drive',
      href: getSafeHttpUrl(profile.top_artworks_drive_url) || '',
      isExternalDrive: true,
    },
  ].filter((doc) => Boolean(doc.href));

  const locationLabel = [profile.location_city, profile.location_country].filter(Boolean).join(', ');
  const firstName = (profile.full_name || 'this artist').trim().split(' ')[0];

  const handleTabChange = (tabId: 'works' | 'collection' | 'about') => {
    setActiveTab(tabId);
    setSelectedCollection(null);
  };

  const handleSelectCollection = (col: CollectionItem) => {
    setSelectedCollection(col);
    try {
      const storageKey = `eras_view_col_${col.id}`;
      if (!sessionStorage.getItem(storageKey)) {
        sessionStorage.setItem(storageKey, '1');
        recordCollectionView(col.id);
      }
    } catch {
      recordCollectionView(col.id);
    }
  };

  const activeCollectionArtworks = selectedCollection
    ? artworks.filter(
        (a) =>
          a.collection_id === selectedCollection.id ||
          (a.collection &&
            a.collection.trim().toLowerCase() === selectedCollection.title.trim().toLowerCase())
      )
    : [];

  return (
    <div style={{ fontFamily: "var(--font-poppins), 'Poppins', sans-serif" }}>
      {/* Horizontal Navigation Tabs aligned with Portfolio & Dashboard style */}
      <div
        role="tablist"
        aria-label="Creator profile sections"
        className="flex items-center gap-6 sm:gap-10 mb-8 border-b border-[#E8E8E3] overflow-x-auto scrollbar-none"
      >
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => handleTabChange(tab.id)}
              className={`pb-3.5 relative flex items-center gap-2 text-xs sm:text-sm cursor-pointer select-none transition-colors shrink-0 whitespace-nowrap ${
                isActive
                  ? 'text-[#1345EE] font-semibold'
                  : 'text-[#6E6E69] font-normal hover:text-[#141413]'
              }`}
            >
              <span>{tab.label}</span>
              {typeof tab.count === 'number' && (
                <span
                  className={`text-[11px] px-2 py-0.5 rounded-full font-medium tabular-nums ${
                    isActive
                      ? 'bg-[#F1F4FF] text-[#1345EE]'
                      : 'bg-[#F7F7F5] text-[#6E6E69]'
                  }`}
                >
                  {tab.count}
                </span>
              )}
              {isActive && (
                <div
                  className="absolute bottom-0 left-0 right-0 h-[2.5px] rounded-full"
                  style={{
                    background: 'linear-gradient(90deg, #082779 0%, #1345EE 62%, #458CFF 100%)',
                  }}
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Tab Content: Selected Works */}
      {activeTab === 'works' && (
        <div>
          {artworks.length > 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4 md:gap-5">
              {artworks.map((artwork) => (
                <ArtworkGridCard key={artwork.id} artwork={artwork} creatorName={profile.full_name} />
              ))}
            </div>
          ) : (
            <div className="text-center py-16 bg-white rounded-[24px] border border-[#E8E8E3] shadow-[0_8px_30px_rgba(0,0,0,0.02)]">
              <Layers size={28} className="mx-auto text-[#A1A19A] mb-2.5" />
              <p className="text-[#6E6E69] text-sm font-normal">No artworks published yet.</p>
            </div>
          )}
        </div>
      )}

      {/* Tab Content: Collections */}
      {activeTab === 'collection' && (
        <div>
          {selectedCollection ? (
            <div>
              <div className="mb-8">
                <button
                  type="button"
                  onClick={() => setSelectedCollection(null)}
                  className="inline-flex items-center gap-1.5 text-xs text-[#6E6E69] hover:text-[#1345EE] transition-colors mb-4 font-medium cursor-pointer"
                >
                  <ArrowLeft size={14} /> Back to all collections
                </button>
                <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 border-b border-[#E8E8E3] pb-5">
                  <div>
                    <h2
                      className="century-heading text-3xl text-[#141413] tracking-tight"
                      style={{
                        fontFamily: "'Century Schoolbook', Century, Georgia, serif",
                        fontStyle: 'italic',
                        fontWeight: 500,
                      }}
                    >
                      {selectedCollection.title}
                    </h2>
                    {selectedCollection.description && (
                      <p className="text-xs text-[#6E6E69] font-normal mt-2 max-w-2xl leading-relaxed">
                        {selectedCollection.description}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-3 text-xs text-[#6E6E69] font-normal shrink-0">
                    <div className="flex items-center gap-1" title={`${selectedCollection.likes_count || 0} likes`}>
                      <Heart size={13} className="text-[#6E6E69]" strokeWidth={1.75} />
                      <span>{selectedCollection.likes_count || 0}</span>
                    </div>
                    <div className="flex items-center gap-1" title={`${selectedCollection.views_count || 0} views`}>
                      <Eye size={13} className="text-[#6E6E69]" strokeWidth={1.75} />
                      <span>{selectedCollection.views_count || 0}</span>
                    </div>
                    <span className="text-[#D1D5DB]">·</span>
                    <span>
                      {activeCollectionArtworks.length}{' '}
                      {activeCollectionArtworks.length === 1 ? 'Artwork' : 'Artworks'}
                    </span>
                  </div>
                </div>
              </div>

              {activeCollectionArtworks.length > 0 ? (
                <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4 md:gap-5">
                  {activeCollectionArtworks.map((artwork) => (
                    <ArtworkGridCard key={artwork.id} artwork={artwork} creatorName={profile.full_name} />
                  ))}
                </div>
              ) : (
                <div className="text-center py-16 bg-white rounded-[24px] border border-[#E8E8E3]">
                  <p className="text-[#6E6E69] text-xs font-normal">
                    No published artworks currently assigned to this collection.
                  </p>
                </div>
              )}
            </div>
          ) : collections.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
              {collections.map((col) => {
                const count = artworks.filter(
                  (a) =>
                    a.collection_id === col.id ||
                    (a.collection &&
                      a.collection.trim().toLowerCase() === col.title.trim().toLowerCase())
                ).length;

                return (
                  <div
                    key={col.id}
                    onClick={() => handleSelectCollection(col)}
                    className="bg-white rounded-[24px] border border-[#E8E8E3] overflow-hidden shadow-2xs hover:shadow-md hover:border-[#D1E0FF] transition-all duration-200 cursor-pointer group flex flex-col"
                  >
                    <div className="h-48 bg-[#F7F7F5] relative overflow-hidden">
                      {col.cover_image_url ? (
                        <img
                          src={col.cover_image_url}
                          alt={col.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#F7F7F5] to-[#ECECE7] text-[#A1A19A]">
                          <Folder size={36} className="opacity-50" />
                        </div>
                      )}
                      <div className="absolute bottom-3 left-3 bg-[#141413]/80 backdrop-blur-xs text-white text-[11px] font-normal px-2.5 py-1 rounded-full flex items-center gap-1.5 shadow-xs">
                        <Layers size={11} />
                        <span>
                          {count} {count === 1 ? 'Artwork' : 'Artworks'}
                        </span>
                      </div>
                    </div>

                    <div className="p-5 flex-1 flex flex-col justify-between">
                      <div>
                        <h3
                          className="century-heading text-xl text-[#141413] tracking-tight mb-1.5 group-hover:text-[#1345EE] transition-colors"
                          style={{
                            fontFamily: "'Century Schoolbook', Century, Georgia, serif",
                            fontStyle: 'italic',
                            fontWeight: 500,
                          }}
                        >
                          {col.title}
                        </h3>
                        {col.description ? (
                          <p className="text-xs text-[#6E6E69] line-clamp-2 font-normal leading-relaxed">
                            {col.description}
                          </p>
                        ) : (
                          <p className="text-xs text-[#A1A19A] font-normal italic">Series Collection</p>
                        )}
                      </div>
                      <div className="mt-4 pt-3 border-t border-[#F0F0EB] flex items-center justify-between text-xs text-[#6E6E69] font-normal">
                        <div className="flex items-center gap-3 text-[11px] text-[#6E6E69]">
                          <div className="flex items-center gap-1" title={`${col.likes_count || 0} likes`}>
                            <Heart size={13} className="text-[#6E6E69]" strokeWidth={1.75} />
                            <span>{col.likes_count || 0}</span>
                          </div>
                          <div className="flex items-center gap-1" title={`${col.views_count || 0} views`}>
                            <Eye size={13} className="text-[#6E6E69]" strokeWidth={1.75} />
                            <span>{col.views_count || 0}</span>
                          </div>
                        </div>
                        <span className="text-[11px] text-[#1345EE] font-medium">Explore Collection</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="text-center py-16 bg-white rounded-[24px] border border-[#E8E8E3]">
              <Folder size={30} className="mx-auto text-[#A1A19A] mb-2.5" />
              <p className="text-[#6E6E69] text-sm font-normal">No collections published yet.</p>
            </div>
          )}
        </div>
      )}

      {/* Tab Content: About (Unified Architectural Editorial Dossier) */}
      {activeTab === 'about' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start animate-in fade-in duration-200">
          {/* LEFT ZONE: Editorial Statement, Biography & Recognition (8 cols) */}
          <div className="lg:col-span-8 bg-white border border-[#E8E8E3] rounded-[24px] p-6 sm:p-9 shadow-[0_6px_28px_rgba(0,0,0,0.03)] divide-y divide-[#F0F0EB]">
            {/* 1. Artist Statement */}
            {profile.artist_statement && (
              <section className="pb-7 first:pt-0">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.14em] text-[#6E6E69] uppercase mb-3">
                  <Quote size={13} className="text-[#141413]" />
                  <span>Artist Statement</span>
                </div>
                <blockquote
                  className="century-heading text-lg sm:text-[21px] text-[#141413] leading-relaxed break-words"
                  style={{
                    fontFamily: "'Century Schoolbook', Century, Georgia, serif",
                    fontStyle: 'italic',
                    fontWeight: 500,
                  }}
                >
                  &ldquo;{profile.artist_statement}&rdquo;
                </blockquote>
              </section>
            )}

            {/* 2. Biography & Practice */}
            {profile.about_me && (
              <section className="py-7 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                  <h3 className="text-[11px] font-semibold tracking-[0.14em] text-[#6E6E69] uppercase">
                    Biography & Practice
                  </h3>
                  {profile.primary_medium && (
                    <span className="text-[11px] font-medium text-[#1345EE] bg-[#F1F4FF] border border-[#D1E0FF] px-2.5 py-0.5 rounded-full">
                      {profile.primary_medium}
                    </span>
                  )}
                </div>
                <div className="text-sm sm:text-[15px] text-[#2C2C2A] leading-[1.8] font-normal space-y-4 break-words">
                  {profile.about_me.split(/\n\s*\n/).map((paragraph, idx) => (
                    <p key={idx}>{paragraph.trim()}</p>
                  ))}
                </div>
              </section>
            )}

            {/* 3. Exhibitions, Awards & Honors */}
            {awardsList.length > 0 && (
              <section className="py-7 first:pt-0 last:pb-0">
                <div className="flex items-center justify-between gap-3 mb-4">
                  <div className="flex items-center gap-2">
                    <Award size={15} className="text-[#141413] shrink-0" />
                    <h3 className="text-[11px] font-semibold tracking-[0.14em] text-[#6E6E69] uppercase">
                      Exhibitions, Awards & Honors
                    </h3>
                  </div>
                  <span className="text-[11px] text-[#6E6E69] font-medium tabular-nums">
                    {awardsList.length} {awardsList.length === 1 ? 'Recognition' : 'Recognitions'}
                  </span>
                </div>

                <ol className="space-y-3">
                  {awardsList.map((item, idx) => (
                    <li key={idx} className="flex items-baseline gap-3.5 group">
                      <span className="text-[11px] font-semibold text-[#1345EE] tabular-nums shrink-0">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <p className="text-sm text-[#141413] leading-relaxed font-normal break-words">
                        {item}
                      </p>
                    </li>
                  ))}
                </ol>
              </section>
            )}

            {/* Empty Narrative State */}
            {!profile.about_me && !profile.artist_statement && awardsList.length === 0 && (
              <section className="py-12 text-center space-y-3">
                <div className="w-11 h-11 rounded-2xl bg-[#F4F4F1] border border-[#E8E8E3] text-[#141413] flex items-center justify-center mx-auto">
                  <Palette size={20} />
                </div>
                <p className="text-sm font-medium text-[#141413]">
                  Creator biography coming soon
                </p>
                <p className="text-xs text-[#6E6E69] max-w-sm mx-auto leading-relaxed">
                  {isOwner
                    ? 'Add your artist statement, practice biography, and exhibition honors to strengthen your public profile.'
                    : 'Browse selected works and curated collections while this creator updates their dossier.'}
                </p>
                {isOwner && (
                  <div className="pt-2">
                    <Link
                      href="/profile"
                      className="btn-premium-gradient-pill px-6 py-2.5 text-xs font-medium inline-flex items-center gap-1.5"
                    >
                      <Pencil size={13} />
                      <span>Complete About Section</span>
                    </Link>
                  </div>
                )}
              </section>
            )}
          </div>

          {/* RIGHT RAIL: Self-hugging compact studio card (4 cols) */}
          <aside className="lg:col-span-4 bg-white border border-[#E8E8E3] rounded-[24px] p-5 shadow-[0_6px_28px_rgba(0,0,0,0.03)] flex flex-col gap-4">
            {/* Studio Details Table */}
            {(locationLabel || profile.primary_medium || profile.created_at) && (
              <div>
                <h3 className="text-[11px] font-semibold tracking-[0.14em] text-[#6E6E69] uppercase mb-2">
                  Studio Overview
                </h3>
                <dl className="divide-y divide-[#F0F0EB] border-y border-[#F0F0EB] text-xs">
                  {locationLabel && (
                    <div className="py-2.5 flex items-center justify-between gap-3">
                      <dt className="inline-flex items-center gap-2 text-[#6E6E69] shrink-0">
                        <MapPin size={13} className="text-[#141413] shrink-0" />
                        <span>Location</span>
                      </dt>
                      <dd className="font-medium text-[#141413] text-right truncate">{locationLabel}</dd>
                    </div>
                  )}
                  {profile.primary_medium && (
                    <div className="py-2.5 flex items-center justify-between gap-3">
                      <dt className="inline-flex items-center gap-2 text-[#6E6E69] shrink-0">
                        <Palette size={13} className="text-[#141413] shrink-0" />
                        <span>Medium</span>
                      </dt>
                      <dd className="font-medium text-[#141413] text-right truncate">{profile.primary_medium}</dd>
                    </div>
                  )}
                  {profile.created_at && (
                    <div className="py-2.5 flex items-center justify-between gap-3">
                      <dt className="inline-flex items-center gap-2 text-[#6E6E69] shrink-0">
                        <Calendar size={13} className="text-[#141413] shrink-0" />
                        <span>Joined</span>
                      </dt>
                      <dd className="font-medium text-[#141413] tabular-nums">
                        {new Date(profile.created_at).getFullYear()}
                      </dd>
                    </div>
                  )}
                </dl>
              </div>
            )}

            {/* Focus Disciplines */}
            {artFormsList.length > 0 && (
              <div>
                <h3 className="text-[11px] font-semibold tracking-[0.14em] text-[#6E6E69] uppercase mb-2">
                  Focus Disciplines
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  {artFormsList.map((tag, idx) => (
                    <span
                      key={idx}
                      className="category-pill-gradient-hover px-3 py-1 rounded-full bg-[#FAFAFB] border border-[#E8E8E3] text-[11px] font-normal text-[#141413]"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Documents & Dossier */}
            {dossierDocuments.length > 0 && (
              <div>
                <h3 className="text-[11px] font-semibold tracking-[0.14em] text-[#6E6E69] uppercase mb-2">
                  Documents & Dossier
                </h3>
                <div className="flex flex-col gap-2">
                  {dossierDocuments.map((doc) => (
                    <a
                      key={doc.id}
                      href={doc.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#FAFAFB] border border-[#E8E8E3] hover:border-[#1345EE] hover:bg-white transition-colors group"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-7 h-7 rounded-lg bg-[#F4F4F1] text-[#141413] flex items-center justify-center shrink-0">
                          {doc.isExternalDrive ? <Globe size={14} /> : <FileText size={14} />}
                        </span>
                        <div className="truncate">
                          <p className="text-xs font-medium text-[#141413] truncate group-hover:text-[#1345EE] transition-colors">
                            {doc.title}
                          </p>
                          <p className="text-[10px] text-[#6E6E69]">{doc.subtitle}</p>
                        </div>
                      </div>
                      {doc.isExternalDrive ? (
                        <ExternalLink size={13} className="text-[#141413] group-hover:text-[#1345EE] shrink-0 ml-2" />
                      ) : (
                        <Download size={13} className="text-[#141413] group-hover:text-[#1345EE] shrink-0 ml-2" />
                      )}
                    </a>
                  ))}
                </div>
              </div>
            )}

            {/* Social Media & Verified Links (Inline Brand Logos Only) */}
            {socialLinksList.length > 0 && (
              <div className="flex items-center justify-between gap-3 pt-3 border-t border-[#F0F0EB]">
                <h3 className="text-[11px] font-semibold tracking-[0.14em] text-[#6E6E69] uppercase shrink-0">
                  Links
                </h3>
                <div className="flex flex-wrap items-center justify-end gap-2">
                  {socialLinksList.map((item, idx) => (
                    <a
                      key={`${item.href}-${idx}`}
                      href={item.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={item.label}
                      title={item.title}
                      className="w-8 h-8 rounded-lg bg-[#FAFAFB] border border-[#E8E8E3] hover:border-[#1345EE] hover:bg-[#F1F4FF] hover:text-[#1345EE] text-[#141413] flex items-center justify-center transition-all"
                    >
                      <SocialBrandLogo brand={item.brand} />
                    </a>
                  ))}
                </div>
              </div>
            )}

            {/* Compact Footer Action */}
            <div className="pt-3 border-t border-[#F0F0EB]">
              {isOwner ? (
                <Link
                  href="/profile"
                  className="btn-gradient-border-hover w-full py-2.5 px-4 rounded-full text-xs font-medium text-center flex items-center justify-center gap-1.5"
                >
                  <Pencil size={13} />
                  <span>Edit Profile Details</span>
                </Link>
              ) : (
                <div className="space-y-2.5">
                  <p className="text-xs text-[#6E6E69] leading-relaxed">
                    Interested in {firstName}&apos;s artworks or commissions?
                  </p>
                  <button
                    type="button"
                    onClick={() => handleTabChange('works')}
                    className="btn-premium-gradient-pill w-full py-2.5 px-4 text-xs font-medium cursor-pointer gap-1.5"
                  >
                    <span>View Selected Works</span>
                    <ArrowRight size={13} />
                  </button>
                </div>
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
