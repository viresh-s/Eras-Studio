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

function InstagramIcon({ size = 14, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
    </svg>
  );
}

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
  if (!trimmed) return null;

  const candidate = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : trimmed.includes(':')
      ? ''
      : `https://${trimmed}`;

  if (!candidate) return null;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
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

function buildInstagramLink(raw?: string | null): { href: string; label: string } | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (/^https?:\/\//i.test(trimmed)) {
    const safe = getSafeHttpUrl(trimmed);
    if (!safe) return null;
    const handle = cleanDisplayUrl(safe).replace(/^instagram\.com\//i, '').replace(/^@/, '');
    return {
      href: safe,
      label: handle ? `@${handle}` : 'Instagram',
    };
  }

  const handle = trimmed.replace(/^@/, '').replace(/^instagram\.com\//i, '').replace(/\/+$/, '');
  if (!handle) return null;
  return {
    href: `https://instagram.com/${encodeURIComponent(handle)}`,
    label: `@${handle}`,
  };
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
    { id: 'about', label: 'About the Creator' },
  ];

  const awardsList: string[] = profile.awards
    ? profile.awards
        .split(/\r?\n|;/)
        .map((item) => item.replace(/^[•\-\*]\s*/, '').trim())
        .filter((item) => item.length > 0)
    : [];

  const artFormsList: string[] = Array.isArray(profile.art_forms)
    ? profile.art_forms.filter(Boolean)
    : typeof profile.art_forms === 'string'
      ? profile.art_forms
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : [];

  const instagramLink = buildInstagramLink(profile.social_links?.instagram);
  const websiteHref = getSafeHttpUrl(profile.portfolio_url || profile.social_links?.website);
  const websiteLabel = cleanDisplayUrl(profile.portfolio_url || profile.social_links?.website);

  const otherLinksList = (
    profile.other_links
      ? profile.other_links
          .split(/[,\n]/)
          .map((l) => l.trim())
          .filter(Boolean)
      : []
  )
    .map((raw) => ({ raw, href: getSafeHttpUrl(raw), label: cleanDisplayUrl(raw) }))
    .filter((item): item is { raw: string; href: string; label: string } => Boolean(item.href));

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

  const hasAnyLinks = Boolean(instagramLink || websiteHref || otherLinksList.length > 0);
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

      {/* Tab Content: About the Creator (Aligned with ERAS Minimalist White + Cobalt Blue Theme) */}
      {activeTab === 'about' && (
        <div className="space-y-6 sm:space-y-8 animate-in fade-in duration-200">
          {/* Editorial Intro & Studio Summary Strip */}
          <div className="bg-white border border-[#E8E8E3] rounded-[24px] p-6 sm:p-8 shadow-[0_8px_30px_rgba(0,0,0,0.03)] flex flex-col md:flex-row md:items-center md:justify-between gap-6">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#F1F4FF] border border-[#D1E0FF] text-[10px] font-semibold uppercase tracking-[0.14em] text-[#1345EE]">
                <span className="w-1.5 h-1.5 rounded-full bg-[#1345EE]" />
                <span>Creator Dossier</span>
              </div>
              <h2
                className="century-heading text-2xl sm:text-3xl text-[#141413] tracking-tight leading-snug"
                style={{
                  fontFamily: "'Century Schoolbook', Century, Georgia, serif",
                  fontStyle: 'italic',
                  fontWeight: 500,
                }}
              >
                About {profile.full_name}
              </h2>
              <p className="text-xs sm:text-sm text-[#6E6E69] font-normal">
                {profile.primary_medium || 'Visual Artist'}
                {locationLabel ? ` · ${locationLabel}` : ''}
              </p>
            </div>

            {/* Studio Key Metrics Capsules */}
            <div className="grid grid-cols-3 gap-2.5 sm:gap-3 shrink-0">
              <div className="px-4 py-3 rounded-2xl bg-[#F8F8FA] border border-[#E8E8E3] text-center">
                <p className="text-lg sm:text-xl font-semibold text-[#141413] tabular-nums">
                  {artworks.length}
                </p>
                <p className="text-[10px] uppercase tracking-[0.1em] text-[#6E6E69] mt-0.5">
                  {artworks.length === 1 ? 'Work' : 'Works'}
                </p>
              </div>
              <div className="px-4 py-3 rounded-2xl bg-[#F8F8FA] border border-[#E8E8E3] text-center">
                <p className="text-lg sm:text-xl font-semibold text-[#141413] tabular-nums">
                  {collections.length}
                </p>
                <p className="text-[10px] uppercase tracking-[0.1em] text-[#6E6E69] mt-0.5">
                  {collections.length === 1 ? 'Series' : 'Collections'}
                </p>
              </div>
              <div className="px-4 py-3 rounded-2xl bg-[#F1F4FF]/70 border border-[#D1E0FF] text-center">
                <p className="text-lg sm:text-xl font-semibold text-[#1345EE] tabular-nums">
                  {profile.created_at ? new Date(profile.created_at).getFullYear() : awardsList.length}
                </p>
                <p className="text-[10px] uppercase tracking-[0.1em] text-[#082779] mt-0.5">
                  {profile.created_at ? 'Joined' : 'Honors'}
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-start">
            {/* LEFT COLUMN: Statement, Biography & Accolades */}
            <div className="lg:col-span-8 flex flex-col gap-6">
              {/* 1. Artist Statement */}
              {profile.artist_statement && (
                <section className="bg-white border border-[#E8E8E3] rounded-[24px] p-6 sm:p-8 shadow-[0_8px_30px_rgba(0,0,0,0.03)] relative overflow-hidden">
                  <div
                    className="absolute left-0 top-6 bottom-6 w-1 rounded-r-full"
                    style={{
                      background: 'linear-gradient(180deg, #082779 0%, #1345EE 62%, #458CFF 100%)',
                    }}
                    aria-hidden="true"
                  />
                  <div className="pl-3 sm:pl-4">
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.14em] text-[#1345EE] uppercase">
                        <Quote size={13} className="text-[#1345EE]" />
                        <span>Artist Statement</span>
                      </span>
                    </div>
                    <blockquote
                      className="century-heading text-lg sm:text-[21px] text-[#141413] leading-relaxed"
                      style={{
                        fontFamily: "'Century Schoolbook', Century, Georgia, serif",
                        fontStyle: 'italic',
                        fontWeight: 500,
                      }}
                    >
                      &ldquo;{profile.artist_statement}&rdquo;
                    </blockquote>
                  </div>
                </section>
              )}

              {/* 2. Biography & Practice */}
              {profile.about_me && (
                <section className="bg-white border border-[#E8E8E3] rounded-[24px] p-6 sm:p-8 shadow-[0_8px_30px_rgba(0,0,0,0.03)]">
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-5 pb-3.5 border-b border-[#F0F0EB]">
                    <h3 className="text-xs font-semibold tracking-[0.14em] text-[#6E6E69] uppercase">
                      Biography & Practice
                    </h3>
                    {profile.primary_medium && (
                      <span className="inline-flex items-center px-3 py-1 rounded-full bg-[#F1F4FF] border border-[#D1E0FF] text-[11px] font-medium text-[#1345EE]">
                        {profile.primary_medium}
                      </span>
                    )}
                  </div>
                  <div className="text-sm sm:text-[15px] text-[#2C2C2A] leading-[1.8] font-normal space-y-4">
                    {profile.about_me.split(/\n\s*\n/).map((paragraph, idx) => (
                      <p key={idx}>{paragraph.trim()}</p>
                    ))}
                  </div>
                </section>
              )}

              {/* 3. Exhibitions, Awards & Honors */}
              {awardsList.length > 0 && (
                <section className="bg-white border border-[#E8E8E3] rounded-[24px] p-6 sm:p-8 shadow-[0_8px_30px_rgba(0,0,0,0.03)]">
                  <div className="flex items-center justify-between gap-3 mb-5 pb-3.5 border-b border-[#F0F0EB]">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-xl bg-[#F1F4FF] border border-[#D1E0FF] flex items-center justify-center text-[#1345EE] shrink-0">
                        <Award size={15} />
                      </div>
                      <h3 className="text-xs font-semibold tracking-[0.14em] text-[#6E6E69] uppercase">
                        Exhibitions, Awards & Honors
                      </h3>
                    </div>
                    <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-[#F8F8FA] border border-[#E8E8E3] text-[#6E6E69] font-medium">
                      {awardsList.length} {awardsList.length === 1 ? 'Recognition' : 'Recognitions'}
                    </span>
                  </div>

                  <ol className="divide-y divide-[#F0F0EB]">
                    {awardsList.map((item, idx) => (
                      <li
                        key={idx}
                        className="py-3.5 first:pt-1 last:pb-1 flex items-start gap-3.5 group"
                      >
                        <span className="text-[11px] font-semibold text-[#1345EE] bg-[#F1F4FF] border border-[#D1E0FF] rounded-lg px-2 py-0.5 tabular-nums shrink-0 mt-0.5">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <p className="text-sm text-[#141413] leading-relaxed font-normal group-hover:text-[#082779] transition-colors">
                          {item}
                        </p>
                      </li>
                    ))}
                  </ol>
                </section>
              )}

              {/* Empty state when creator hasn't added narrative yet */}
              {!profile.about_me && !profile.artist_statement && awardsList.length === 0 && (
                <section className="bg-white border border-[#E8E8E3] rounded-[24px] p-10 text-center shadow-[0_8px_30px_rgba(0,0,0,0.03)] space-y-3">
                  <div className="w-11 h-11 rounded-2xl bg-[#F1F4FF] border border-[#D1E0FF] text-[#1345EE] flex items-center justify-center mx-auto">
                    <Palette size={20} />
                  </div>
                  <p className="text-sm font-medium text-[#141413]">
                    Creator biography coming soon
                  </p>
                  <p className="text-xs text-[#6E6E69] max-w-sm mx-auto">
                    {isOwner
                      ? 'Add your artist statement, practice biography, and exhibition honors to strengthen your public dossier.'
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

            {/* RIGHT SIDEBAR: Studio Details, Documents, Verified Links & Action Card */}
            <aside className="lg:col-span-4 flex flex-col gap-6 w-full">
              {/* 1. Studio & Practice */}
              <div className="bg-white border border-[#E8E8E3] rounded-[24px] p-6 shadow-[0_8px_30px_rgba(0,0,0,0.03)] flex flex-col gap-5">
                <h3 className="text-xs font-semibold tracking-[0.14em] text-[#6E6E69] uppercase pb-3 border-b border-[#F0F0EB]">
                  Studio & Practice
                </h3>

                <div className="flex flex-col gap-4 text-xs">
                  {locationLabel && (
                    <div className="flex items-start gap-3">
                      <div className="w-8 h-8 rounded-xl bg-[#F1F4FF] border border-[#D1E0FF] flex items-center justify-center text-[#1345EE] shrink-0">
                        <MapPin size={14} />
                      </div>
                      <div>
                        <p className="text-[11px] text-[#6E6E69] font-normal">Studio Location</p>
                        <p className="text-[#141413] font-medium mt-0.5">{locationLabel}</p>
                      </div>
                    </div>
                  )}

                  {profile.primary_medium && (
                    <div className="flex items-start gap-3">
                      <div className="w-8 h-8 rounded-xl bg-[#F1F4FF] border border-[#D1E0FF] flex items-center justify-center text-[#1345EE] shrink-0">
                        <Palette size={14} />
                      </div>
                      <div>
                        <p className="text-[11px] text-[#6E6E69] font-normal">Primary Medium</p>
                        <p className="text-[#141413] font-medium mt-0.5">{profile.primary_medium}</p>
                      </div>
                    </div>
                  )}

                  {profile.created_at && (
                    <div className="flex items-start gap-3">
                      <div className="w-8 h-8 rounded-xl bg-[#F8F8FA] border border-[#E8E8E3] flex items-center justify-center text-[#141413] shrink-0">
                        <Calendar size={14} />
                      </div>
                      <div>
                        <p className="text-[11px] text-[#6E6E69] font-normal">Member Since</p>
                        <p className="text-[#141413] font-medium mt-0.5">
                          {new Date(profile.created_at).getFullYear()}
                        </p>
                      </div>
                    </div>
                  )}

                  <div className="flex items-start gap-3">
                    <div className="w-8 h-8 rounded-xl bg-[#F8F8FA] border border-[#E8E8E3] flex items-center justify-center text-[#141413] shrink-0">
                      <Layers size={14} />
                    </div>
                    <div>
                      <p className="text-[11px] text-[#6E6E69] font-normal">Archive Summary</p>
                      <p className="text-[#141413] font-medium mt-0.5">
                        {artworks.length} {artworks.length === 1 ? 'Artwork' : 'Artworks'}
                        {collections.length > 0 &&
                          ` · ${collections.length} ${collections.length === 1 ? 'Collection' : 'Collections'}`}
                      </p>
                    </div>
                  </div>
                </div>

                {artFormsList.length > 0 && (
                  <div className="pt-4 border-t border-[#F0F0EB]">
                    <p className="text-[11px] text-[#6E6E69] font-semibold uppercase tracking-wider mb-2.5">
                      Focus Disciplines
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {artFormsList.map((tag, idx) => (
                        <span
                          key={idx}
                          className="category-pill-gradient-hover px-3 py-1 rounded-full bg-[#F7F7F5] border border-[#E8E8E3] text-[11px] font-normal text-[#141413]"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* 2. Documents & Dossier */}
              {dossierDocuments.length > 0 && (
                <div className="bg-white border border-[#E8E8E3] rounded-[24px] p-6 shadow-[0_8px_30px_rgba(0,0,0,0.03)] flex flex-col gap-4">
                  <h3 className="text-xs font-semibold tracking-[0.14em] text-[#6E6E69] uppercase pb-3 border-b border-[#F0F0EB]">
                    Documents & Dossier
                  </h3>

                  <div className="flex flex-col gap-2.5">
                    {dossierDocuments.map((doc) => (
                      <a
                        key={doc.id}
                        href={doc.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="card-gradient-border-hover flex items-center justify-between p-3 rounded-2xl cursor-pointer group"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-8 h-8 rounded-xl bg-[#F1F4FF] border border-[#D1E0FF] flex items-center justify-center text-[#1345EE] shrink-0">
                            {doc.isExternalDrive ? <Globe size={15} /> : <FileText size={15} />}
                          </div>
                          <div className="truncate">
                            <p className="text-xs font-medium text-[#141413] truncate">{doc.title}</p>
                            <p className="text-[10px] text-[#6E6E69]">{doc.subtitle}</p>
                          </div>
                        </div>
                        {doc.isExternalDrive ? (
                          <ExternalLink
                            size={14}
                            className="text-[#6E6E69] group-hover:text-[#1345EE] transition-colors shrink-0 ml-2"
                          />
                        ) : (
                          <Download
                            size={14}
                            className="text-[#6E6E69] group-hover:text-[#1345EE] transition-colors shrink-0 ml-2"
                          />
                        )}
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {/* 3. Online & Verified Links */}
              {hasAnyLinks && (
                <div className="bg-white border border-[#E8E8E3] rounded-[24px] p-6 shadow-[0_8px_30px_rgba(0,0,0,0.03)] flex flex-col gap-3.5">
                  <h3 className="text-xs font-semibold tracking-[0.14em] text-[#6E6E69] uppercase pb-3 border-b border-[#F0F0EB]">
                    Online & Verified Links
                  </h3>

                  <div className="flex flex-col gap-1.5">
                    {instagramLink && (
                      <a
                        href={instagramLink.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between p-2.5 rounded-xl hover:bg-[#F7F7F5] transition-colors group text-xs text-[#141413]"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <InstagramIcon size={14} className="text-[#1345EE] shrink-0" />
                          <span className="font-normal truncate">{instagramLink.label}</span>
                        </div>
                        <ExternalLink
                          size={13}
                          className="text-[#8A909D] group-hover:text-[#1345EE] transition-colors shrink-0 ml-2"
                        />
                      </a>
                    )}

                    {websiteHref && (
                      <a
                        href={websiteHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between p-2.5 rounded-xl hover:bg-[#F7F7F5] transition-colors group text-xs text-[#141413]"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Globe size={14} className="text-[#1345EE] shrink-0" />
                          <span className="font-normal truncate">{websiteLabel}</span>
                        </div>
                        <ExternalLink
                          size={13}
                          className="text-[#8A909D] group-hover:text-[#1345EE] transition-colors shrink-0 ml-2"
                        />
                      </a>
                    )}

                    {otherLinksList.map((link, idx) => (
                      <a
                        key={idx}
                        href={link.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between p-2.5 rounded-xl hover:bg-[#F7F7F5] transition-colors group text-xs text-[#141413]"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <ExternalLink size={14} className="text-[#6E6E69] shrink-0" />
                          <span className="font-normal truncate">{link.label}</span>
                        </div>
                        <ExternalLink
                          size={13}
                          className="text-[#8A909D] group-hover:text-[#1345EE] transition-colors shrink-0 ml-2"
                        />
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {/* 4. Action Card (Signature ERAS White + Blue Gradient Theme) */}
              {isOwner ? (
                <div className="bg-[#F8F9FC] border border-[#D1E0FF] rounded-[24px] p-6 shadow-2xs flex flex-col gap-3.5">
                  <div className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#1345EE]">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#1345EE]" />
                    <span>Creator Preview</span>
                  </div>
                  <p className="text-xs text-[#6E6E69] leading-relaxed">
                    Collectors and galleries see this About dossier when previewing your studio profile.
                  </p>
                  <div className="flex flex-col gap-2.5 pt-1">
                    <Link
                      href="/profile"
                      className="btn-premium-gradient-pill w-full py-2.5 px-4 text-xs font-medium text-center gap-1.5"
                    >
                      <Pencil size={13} />
                      <span>Edit Profile Dossier</span>
                    </Link>
                    <Link
                      href="/portfolio"
                      className="btn-gradient-border-hover w-full py-2.5 px-4 rounded-full text-xs font-medium text-center flex items-center justify-center gap-1.5"
                    >
                      <span>Back to Portfolio</span>
                    </Link>
                  </div>
                </div>
              ) : (
                <div
                  style={{
                    background:
                      'linear-gradient(#ffffff, #ffffff) padding-box, linear-gradient(90deg, #082779 0%, #1345EE 62%, #458CFF 100%) border-box',
                    border: '1.5px solid transparent',
                    boxShadow: '0px 10px 28px rgba(19, 69, 238, 0.08)',
                  }}
                  className="rounded-[24px] p-6 flex flex-col gap-3"
                >
                  <span className="text-[10px] font-semibold text-[#1345EE] uppercase tracking-[0.14em]">
                    Acquisitions & Inquiries
                  </span>
                  <h4
                    className="century-heading text-xl text-[#141413]"
                    style={{
                      fontFamily: "'Century Schoolbook', Century, Georgia, serif",
                      fontStyle: 'italic',
                      fontWeight: 500,
                    }}
                  >
                    Interested in {firstName}&apos;s work?
                  </h4>
                  <p className="text-xs text-[#6E6E69] leading-relaxed font-normal">
                    Explore available artworks to submit a private acquisition inquiry, commission request, or curatorial question.
                  </p>
                  <div className="flex flex-col gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => handleTabChange('works')}
                      className="btn-premium-gradient-pill w-full py-2.5 px-4 text-xs font-medium cursor-pointer gap-1.5"
                    >
                      <span>View Selected Works</span>
                      <ArrowRight size={13} />
                    </button>
                    {collections.length > 0 && (
                      <button
                        type="button"
                        onClick={() => handleTabChange('collection')}
                        className="btn-gradient-border-hover w-full py-2.5 px-4 rounded-full text-xs font-medium cursor-pointer"
                      >
                        <span>Explore Collections</span>
                      </button>
                    )}
                  </div>
                </div>
              )}
            </aside>
          </div>
        </div>
      )}
    </div>
  );
}
