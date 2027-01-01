import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ChevronRight } from 'lucide-react';
import { getAuthenticatedProfile, getAuthenticatedUser } from '@/lib/supabase/server';
import AccountSettingsForm from '@/components/features/creator/AccountSettingsForm';

export default async function SettingsPage() {
  const user = await getAuthenticatedUser();
  if (!user) redirect('/login');

  const profile = await getAuthenticatedProfile(user.id);
  if (!profile) redirect('/login');

  return (
    <div className="max-w-5xl mx-auto py-1 sm:py-2 space-y-5 animate-in fade-in duration-200">
      {/* Compact Editorial Header */}
      <div className="border-b border-[#E8E8E3] pb-4 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-medium text-[#8A8A85] mb-1.5">
            <Link href="/discovery" className="hover:text-[#141413] transition-colors">
              Studio
            </Link>
            <ChevronRight className="w-3.5 h-3.5" />
            <span className="text-[#141413]">Account Settings</span>
          </div>
          <h1
            className="century-heading text-2xl sm:text-3xl text-[#141413] tracking-tight leading-tight"
            style={{
              fontFamily: '"Century", \'Century Schoolbook\', Georgia, serif',
              fontStyle: 'italic',
              fontWeight: 500,
            }}
          >
            Account & Security
          </h1>
        </div>
        <p className="text-xs text-[#6E6E69]">
          Manage sign-in credentials, password, and account security
        </p>
      </div>

      <AccountSettingsForm
        currentEmail={user.email!}
        userProfile={profile}
        userCreatedAt={user.created_at || profile.created_at}
      />
    </div>
  );
}
