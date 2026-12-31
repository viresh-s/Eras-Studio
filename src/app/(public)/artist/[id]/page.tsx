import Link from 'next/link';
import { ArrowLeft, Pencil } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { notFound } from 'next/navigation';
import ProfileTabs from '@/components/features/creator/ProfileTabs';
import ReportUserButton from '@/components/features/user/ReportUserButton';
import ArtistProfileAvatar from '@/components/features/creator/ArtistProfileAvatar';
import ProfileViewTracker from '@/components/features/creator/ProfileViewTracker';
import { getCreatorCollections } from '@/actions/collectionActions';

interface ArtistProfilePageProps {
  params: Promise<{ id: string }>;
}

export default async function ArtistProfilePage({ params }: ArtistProfilePageProps) {
  const { id } = await params;
  const supabase = await createClient();

  // Concurrently fetch profile, published artworks, auth user, and collections
  const [
    { data: profile },
    { data: artworks },
    { data: { user } },
    collections,
  ] = await Promise.all([
    supabase
      .from('profiles')
      .select('*')
      .eq('id', id)
      .maybeSingle(),
    supabase
      .from('artworks')
      .select('*')
      .eq('creator_id', id)
      .eq('is_published', true)
      .order('created_at', { ascending: false }),
    supabase.auth.getUser(),
    getCreatorCollections(id),
  ]);

  if (!profile || profile.role !== 'Creator') {
    notFound();
  }

  const getInitials = (name: string) => {
    if (!name) return '?';
    const parts = name.trim().split(' ');
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return name.substring(0, 2).toUpperCase();
  };

  const isOwner = user?.id === profile.id;

  // Determine subscription tier ('pro' | 'lite' | 'free')
  const rawPlan = (profile.plan || '').toLowerCase().trim();
  const isPro = Boolean(profile.is_premium || rawPlan === 'pro' || rawPlan === 'elite');
  const isLite = !isPro && (rawPlan === 'lite' || rawPlan === 'light');

  const tierConfig = isPro
    ? {
        label: 'Pro Creator',
        badgeClass: 'bg-[#F1F4FF] border-[#D1E0FF] text-[#082779]',
        dotClass: 'bg-[#1345EE]',
      }
    : isLite
    ? {
        label: 'Lite Creator',
        badgeClass: 'bg-[#F1F4FF]/80 border-[#D1E0FF] text-[#1345EE]',
        dotClass: 'bg-[#458CFF]',
      }
    : {
        label: 'Studio Creator',
        badgeClass: 'bg-[#F8F8F8] border-[#E8E8E3] text-[#6E6E69]',
        dotClass: 'bg-[#6E6E69]',
      };

  return (
    <div className="min-h-screen bg-white pb-20">
      <ProfileViewTracker
        profileId={profile.id}
        viewerId={user?.id}
        isOwner={isOwner}
      />

      {isOwner && (
        <div className="bg-[#F8F8FA] border-b border-[#E8E8E3]">
          <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-[#6E6E69]">
              <span className="w-2 h-2 rounded-full bg-[#1345EE] shrink-0" />
              <span>
                <strong className="font-medium text-[#141413]">Preview Profile</strong> — This is how collectors and galleries view your public page.
              </span>
            </div>
            <div className="flex items-center gap-2.5">
              <Link
                href="/portfolio"
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium text-[#6E6E69] hover:text-[#141413] bg-white border border-[#E8E8E3] transition-colors"
              >
                <ArrowLeft size={13} />
                <span>Portfolio</span>
              </Link>
              <Link
                href="/profile"
                className="btn-gradient-border-hover inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium"
              >
                <Pencil size={12} />
                <span>Edit Profile</span>
              </Link>
            </div>
          </div>
        </div>
      )}

      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 pt-6 sm:pt-10">
        
        {/* Cover Image (Rounded architectural frame matching ERAS palette) */}
        <div className="h-36 sm:h-48 md:h-64 rounded-[24px] bg-gradient-to-br from-[#082779] via-[#1345EE] to-[#458CFF] relative overflow-hidden shadow-xs border border-[#E8E8E3] mx-auto max-w-6xl">
          {profile.cover_image_url ? (
            <img
              src={profile.cover_image_url}
              alt="Cover"
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="absolute inset-0">
              <div className="absolute -top-12 left-1/4 w-72 h-72 bg-[#458CFF]/35 rounded-full blur-3xl" />
              <div className="absolute bottom-0 right-1/5 w-56 h-56 bg-[#082779]/50 rounded-full blur-2xl" />
            </div>
          )}
        </div>

        {/* Centered Avatar (Enlarged with Click-to-View Pop-up Window) */}
        <div className="relative -mt-16 sm:-mt-18 md:-mt-20 flex justify-center z-10">
          <ArtistProfileAvatar
            profilePicUrl={profile.profile_pic_url}
            fullName={profile.full_name}
            initials={getInitials(profile.full_name)}
          />
        </div>

        {/* Centered Info */}
        <div className="text-center mt-6 mb-12 max-w-3xl mx-auto">
          <p className="text-[11px] text-gray-500 font-medium mb-3 font-sans" style={{ fontFamily: "'Poppins', sans-serif" }}>
            {profile.primary_medium || 'Artist'} 
            {profile.location_city && ` · ${profile.location_city}`}
          </p>
          
          <h1
            className="text-3xl sm:text-5xl md:text-6xl text-gray-900 mb-5 tracking-tight font-serif italic"
            style={{ fontFamily: "'Century Schoolbook', Century, serif", fontStyle: 'italic' }}
          >
            {profile.full_name}
          </h1>

          <div className="flex justify-center items-center gap-3">
             <span
               className={`inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold rounded-full border shadow-2xs ${tierConfig.badgeClass}`}
               style={{ fontFamily: "'Poppins', sans-serif" }}
             >
               <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${tierConfig.dotClass}`} />
               <span>{tierConfig.label}</span>
             </span>
             {user && !isOwner && (
                <ReportUserButton
                  reportedUserId={profile.id}
                  reportedUserName={profile.full_name}
                  currentUserId={user.id}
                  variant="icon-only"
                />
             )}
          </div>
        </div>

        {/* Profile Tabs */}
        <div className="mt-8 max-w-6xl mx-auto">
          <ProfileTabs
            artworks={artworks || []}
            profile={profile}
            collections={collections || []}
            isOwner={isOwner}
            currentUserId={user?.id}
          />
        </div>
      </div>
    </div>
  );
}
