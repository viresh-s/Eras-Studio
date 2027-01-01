'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import { changeEmail, changePassword, deleteAccount } from '@/actions/accountActions';
import { getReadableClientError } from '@/lib/utils/errorMessage';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  Trash2,
} from 'lucide-react';

interface AccountSettingsFormProps {
  currentEmail: string;
  userProfile?: {
    id?: string;
    full_name?: string | null;
    profile_pic_url?: string | null;
    role?: string | null;
    created_at?: string | null;
    is_premium?: boolean | null;
  } | null;
  userCreatedAt?: string | null;
}

type SettingsTab = 'credentials' | 'password' | 'danger';

const SETTINGS_TABS: { key: SettingsTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { key: 'credentials', label: 'Email & Sign-In', icon: Mail },
  { key: 'password', label: 'Password', icon: KeyRound },
  { key: 'danger', label: 'Delete Account', icon: AlertTriangle },
];

export default function AccountSettingsForm({
  currentEmail,
  userProfile,
}: AccountSettingsFormProps) {
  const [activeTab, setActiveTab] = useState<SettingsTab>('credentials');

  // Email states
  const [newEmail, setNewEmail] = useState('');
  const [emailSubmitting, setEmailSubmitting] = useState(false);
  const [emailState, setEmailState] = useState<{ success?: string; error?: string } | null>(null);

  // Password states
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [passwordSubmitting, setPasswordSubmitting] = useState(false);
  const [passwordState, setPasswordState] = useState<{ success?: string; error?: string } | null>(null);

  // Delete states
  const [deletePassword, setDeletePassword] = useState('');
  const [showDeletePassword, setShowDeletePassword] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteSubmitting, setDeleteSubmitting] = useState(false);
  const [deleteState, setDeleteState] = useState<{ error?: string } | null>(null);

  useEffect(() => {
    if (!emailState) return;
    const timer = setTimeout(() => setEmailState(null), 4500);
    return () => clearTimeout(timer);
  }, [emailState]);

  useEffect(() => {
    if (!passwordState) return;
    const timer = setTimeout(() => setPasswordState(null), 4500);
    return () => clearTimeout(timer);
  }, [passwordState]);

  const passwordLengthOk = password.length >= 6;
  const passwordsMatch = password.length > 0 && confirmPassword.length > 0 && password === confirmPassword;

  const handleEmailChange = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setEmailState(null);

    if (!newEmail.trim() || newEmail.trim().toLowerCase() === currentEmail.toLowerCase()) {
      setEmailState({ error: 'Please enter a different, valid email address.' });
      return;
    }

    setEmailSubmitting(true);
    try {
      const formData = new FormData(e.currentTarget);
      const result = await changeEmail(formData);
      setEmailState(result);
      if (result.success) {
        setNewEmail('');
      }
    } catch (err: unknown) {
      setEmailState({ error: getReadableClientError(err, 'Unable to update email. Please try again.') });
    } finally {
      setEmailSubmitting(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setPasswordState(null);

    if (password.length < 6) {
      setPasswordState({ error: 'Password must be at least 6 characters long.' });
      return;
    }

    if (password !== confirmPassword) {
      setPasswordState({ error: 'Passwords do not match.' });
      return;
    }

    setPasswordSubmitting(true);
    try {
      const formData = new FormData(e.currentTarget);
      const result = await changePassword(formData);
      setPasswordState(result);
      if (result.success) {
        setPassword('');
        setConfirmPassword('');
      }
    } catch (err: unknown) {
      setPasswordState({ error: getReadableClientError(err, 'Unable to update password. Please try again.') });
    } finally {
      setPasswordSubmitting(false);
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setDeleteState(null);

    if (!deletePassword) {
      setDeleteState({ error: 'Please enter your current password to confirm account deletion.' });
      return;
    }

    setDeleteSubmitting(true);
    try {
      const formData = new FormData(e.currentTarget);
      const result = await deleteAccount(formData);
      if (result?.error) {
        setDeleteState(result);
        setDeleteSubmitting(false);
      }
    } catch (err: unknown) {
      setDeleteState({ error: getReadableClientError(err, 'Failed to process account deletion.') });
      setDeleteSubmitting(false);
    }
  };

  const displayName = userProfile?.full_name || 'Studio Member';
  const roleLabel =
    userProfile?.role === 'Creator'
      ? 'Creator Account'
      : userProfile?.role === 'Admin'
        ? 'Administrator'
        : 'Collector Account';

  return (
    <div
      style={{ fontFamily: "var(--font-poppins), 'Poppins', sans-serif" }}
      className="bg-white rounded-[24px] border border-[#E8E8E3] shadow-[0_10px_40px_rgba(0,0,0,0.03)] overflow-hidden"
    >
      <div className="grid grid-cols-1 md:grid-cols-[260px_1fr]">
        {/* Left Navigation Rail (Matches EditProfileForm architecture) */}
        <nav
          aria-label="Account settings navigation"
          className="border-b md:border-b-0 md:border-r border-[#E8E8E3] bg-white flex flex-col justify-between"
        >
          <div>
            {/* Compact Identity Banner */}
            <div className="p-4 sm:p-5 border-b border-[#E8E8E3] flex items-center gap-3">
              <div className="relative w-11 h-11 rounded-full overflow-hidden bg-[#F4F4F1] border border-[#E8E8E3] flex items-center justify-center text-[#141413] font-semibold text-xs shrink-0">
                {userProfile?.profile_pic_url ? (
                  <Image
                    src={userProfile.profile_pic_url}
                    alt={displayName}
                    fill
                    sizes="44px"
                    className="object-cover"
                  />
                ) : (
                  <span>{(displayName || currentEmail || 'E')[0].toUpperCase()}</span>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-[#141413] truncate">{displayName}</p>
                <p className="text-[11px] text-[#6E6E69] truncate">{currentEmail}</p>
                <div className="flex items-center gap-1.5 mt-1">
                  <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                  <span className="text-[10px] text-[#6E6E69] font-medium">{roleLabel}</span>
                </div>
              </div>
            </div>

            {/* Interactive Tab Menu (Scrollable horizontally on mobile, stacked on desktop) */}
            <div
              role="tablist"
              aria-label="Account sections"
              className="p-2.5 sm:p-3 flex flex-row overflow-x-auto md:flex-col gap-1.5 scrollbar-none"
            >
              {SETTINGS_TABS.map((tab) => {
                const isActive = activeTab === tab.key;
                const isDanger = tab.key === 'danger';
                const Icon = tab.icon;

                return (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setActiveTab(tab.key)}
                    className={`w-auto md:w-full shrink-0 whitespace-nowrap text-left px-3.5 py-2.5 rounded-xl flex items-center justify-between gap-3 transition-all duration-150 cursor-pointer ${
                      isDanger
                        ? isActive
                          ? 'bg-[#FDF2F2] text-[#9E3333] font-semibold'
                          : 'text-[#9E3333]/80 hover:bg-[#FDF7F7] hover:text-[#9E3333] font-medium'
                        : isActive
                          ? 'bg-[#F1F2FF] text-[#1345EE] font-semibold'
                          : 'text-[#646A77] hover:bg-[#F7F7F5] hover:text-[#141413] font-medium'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 text-[13px]">
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          isDanger
                            ? 'text-[#9E3333]'
                            : isActive
                              ? 'text-[#1345EE]'
                              : 'text-[#141413]'
                        }`}
                      />
                      <span>{tab.label}</span>
                    </span>
                    {isActive && (
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                          isDanger ? 'bg-[#9E3333]' : 'bg-[#1345EE]'
                        }`}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </nav>

        {/* Right Main Content Pane — Single Focused Section */}
        <main className="p-5 sm:p-7 md:p-8">
          {/* TAB 1: Email & Sign-In */}
          {activeTab === 'credentials' && (
            <section className="space-y-5 animate-in fade-in duration-150">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F0F0EB] pb-4">
                <div>
                  <h2 className="text-base font-semibold text-[#141413]">Email & Sign-In</h2>
                  <p className="text-xs text-[#6E6E69] mt-0.5">
                    Update the primary email address associated with your account.
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#F0F5F1] border border-[#CDE3D4] text-[#28633B] text-[11px] font-medium">
                  <Check className="w-3 h-3" />
                  <span>Verified Primary</span>
                </span>
              </div>

              <div className="px-4 py-3 rounded-xl bg-[#FAFAFB] border border-[#E8E8E3] flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-[10px] uppercase tracking-[0.12em] font-semibold text-[#8A8A85] block">
                    Current Email
                  </span>
                  <span className="text-sm font-medium text-[#141413] mt-0.5 block">
                    {currentEmail}
                  </span>
                </div>
                <span className="text-[11px] text-[#6E6E69]">Active across sessions</span>
              </div>

              {emailState?.success && (
                <div className="flex items-start gap-2.5 p-3 rounded-xl bg-[#F1F4FF] border border-[#D1E0FF] text-[#0B2E8A] text-xs animate-in fade-in duration-150">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#1345EE]" />
                  <span className="font-medium">{emailState.success}</span>
                </div>
              )}

              {emailState?.error && (
                <div className="flex items-start gap-2.5 p-3 rounded-xl bg-[#FDF2F2] border border-[#F2C6C6] text-[#9E3333] text-xs animate-in fade-in duration-150">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#B83838]" />
                  <span className="font-medium">{emailState.error}</span>
                </div>
              )}

              <form onSubmit={handleEmailChange} className="space-y-4">
                <Input
                  label="Update to New Email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="artist@example.com"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  leftIcon={<Mail className="w-4 h-4 text-[#141413]" />}
                  required
                />
                <div className="flex justify-end pt-1">
                  <button
                    type="submit"
                    disabled={emailSubmitting}
                    className="btn-premium-gradient-pill px-6 py-2.5 text-xs font-medium cursor-pointer w-full sm:w-auto gap-2"
                  >
                    {emailSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Send Verification Link</span>
                  </button>
                </div>
              </form>
            </section>
          )}

          {/* TAB 2: Password */}
          {activeTab === 'password' && (
            <section className="space-y-5 animate-in fade-in duration-150">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F0F0EB] pb-4">
                <div>
                  <h2 className="text-base font-semibold text-[#141413]">Password</h2>
                  <p className="text-xs text-[#6E6E69] mt-0.5">
                    Set a strong password of at least 6 characters to keep your studio secure.
                  </p>
                </div>
              </div>

              {passwordState?.success && (
                <div className="flex items-start gap-2.5 p-3 rounded-xl bg-[#F1F4FF] border border-[#D1E0FF] text-[#0B2E8A] text-xs animate-in fade-in duration-150">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#1345EE]" />
                  <span className="font-medium">{passwordState.success}</span>
                </div>
              )}

              {passwordState?.error && (
                <div className="flex items-start gap-2.5 p-3 rounded-xl bg-[#FDF2F2] border border-[#F2C6C6] text-[#9E3333] text-xs animate-in fade-in duration-150">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#B83838]" />
                  <span className="font-medium">{passwordState.error}</span>
                </div>
              )}

              <form onSubmit={handlePasswordChange} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input
                    label="New Password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    minLength={6}
                    placeholder="At least 6 characters"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    leftIcon={<Lock className="w-4 h-4 text-[#141413]" />}
                    rightIcon={
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="text-[#6E6E69] hover:text-[#141413] transition-colors p-1 cursor-pointer"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    }
                    required
                  />

                  <Input
                    label="Confirm New Password"
                    name="confirm_password"
                    type={showConfirmPassword ? 'text' : 'password'}
                    minLength={6}
                    placeholder="Re-type new password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    leftIcon={<Lock className="w-4 h-4 text-[#141413]" />}
                    rightIcon={
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                        className="text-[#6E6E69] hover:text-[#141413] transition-colors p-1 cursor-pointer"
                        aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                      >
                        {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    }
                    required
                  />
                </div>

                {password.length > 0 && (
                  <div className="p-3 rounded-xl bg-[#FAFAFB] border border-[#E8E8E3] space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-[#6E6E69]">Password Strength</span>
                      <span
                        className={`font-semibold ${
                          password.length >= 10
                            ? 'text-[#28633B]'
                            : passwordLengthOk
                              ? 'text-[#1345EE]'
                              : 'text-[#B83838]'
                        }`}
                      >
                        {password.length >= 10 ? 'Strong' : passwordLengthOk ? 'Adequate' : 'Too Short'}
                      </span>
                    </div>
                    <div className="w-full bg-[#E8E8E3] h-1.5 rounded-full overflow-hidden">
                      <div
                        className={`h-full transition-all duration-300 ${
                          password.length >= 10
                            ? 'w-full bg-[#28633B]'
                            : passwordLengthOk
                              ? 'w-2/3 bg-[#1345EE]'
                              : 'w-1/3 bg-[#B83838]'
                        }`}
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-4 text-[11px]">
                      <span
                        className={`flex items-center gap-1 ${
                          passwordLengthOk ? 'text-[#28633B]' : 'text-[#8A8A85]'
                        }`}
                      >
                        <Check className="w-3 h-3" /> Minimum 6 characters
                      </span>
                      {confirmPassword.length > 0 && (
                        <span
                          className={`flex items-center gap-1 ${
                            passwordsMatch ? 'text-[#28633B]' : 'text-[#B83838]'
                          }`}
                        >
                          {passwordsMatch ? <Check className="w-3 h-3" /> : <AlertCircle className="w-3 h-3" />}
                          {passwordsMatch ? 'Passwords match' : 'Passwords do not match'}
                        </span>
                      )}
                    </div>
                  </div>
                )}

                <div className="flex justify-end pt-1">
                  <button
                    type="submit"
                    disabled={passwordSubmitting}
                    className="btn-premium-gradient-pill px-6 py-2.5 text-xs font-medium cursor-pointer w-full sm:w-auto gap-2"
                  >
                    {passwordSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Update Password</span>
                  </button>
                </div>
              </form>
            </section>
          )}

          {/* TAB 3: Delete Account */}
          {activeTab === 'danger' && (
            <section className="space-y-4 animate-in fade-in duration-150">
              <div className="border-b border-[#F4E0E0] pb-4">
                <h2 className="text-base font-semibold text-[#9E3333]">Delete Account</h2>
                <p className="text-xs text-[#6E6E69] mt-0.5">
                  Permanently remove your profile, uploaded artworks, dossier files, and messages. This cannot be undone.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-[#FDF7F7] border border-[#F2D8D8] space-y-2 text-xs">
                <p className="font-semibold text-[#9E3333]">What happens when you delete your account:</p>
                <ul className="list-disc list-inside space-y-1 text-[11px] text-[#6E6E69]">
                  <li>Your public profile, artworks, and discovery listings are permanently deleted.</li>
                  <li>All dossier files, statements, and active inquiries/messages are removed.</li>
                  <li>Any pending COR applications or consultations are permanently closed.</li>
                </ul>
              </div>

              {deleteState?.error && (
                <div className="flex items-start gap-2.5 p-3 rounded-xl bg-[#FDF2F2] border border-[#F2C6C6] text-[#9E3333] text-xs animate-in fade-in duration-150">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#B83838]" />
                  <span className="font-medium">{deleteState.error}</span>
                </div>
              )}

              {!isDeleting ? (
                <div className="flex justify-end pt-1">
                  <Button
                    type="button"
                    variant="danger"
                    size="md"
                    onClick={() => setIsDeleting(true)}
                    leftIcon={<Trash2 className="w-3.5 h-3.5" />}
                    className="px-5 h-10 text-xs font-semibold"
                  >
                    Delete Account
                  </Button>
                </div>
              ) : (
                <form
                  onSubmit={handleDeleteAccount}
                  className="p-4 sm:p-5 rounded-xl bg-[#FAFAFB] border border-[#F2D8D8] space-y-4 animate-in fade-in duration-150"
                >
                  <Input
                    label="Enter Current Password to Confirm"
                    name="password"
                    type={showDeletePassword ? 'text' : 'password'}
                    placeholder="Enter your current password"
                    value={deletePassword}
                    onChange={(e) => setDeletePassword(e.target.value)}
                    leftIcon={<Lock className="w-4 h-4 text-[#141413]" />}
                    rightIcon={
                      <button
                        type="button"
                        onClick={() => setShowDeletePassword(!showDeletePassword)}
                        className="text-[#6E6E69] hover:text-[#141413] transition-colors p-1 cursor-pointer"
                        aria-label={showDeletePassword ? 'Hide password' : 'Show password'}
                      >
                        {showDeletePassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    }
                    required
                  />

                  <div className="flex flex-col sm:flex-row items-center justify-end gap-2.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="md"
                      onClick={() => {
                        setIsDeleting(false);
                        setDeletePassword('');
                        setDeleteState(null);
                      }}
                      className="w-full sm:w-auto h-9 text-xs"
                    >
                      Cancel
                    </Button>
                    <Button
                      type="submit"
                      variant="danger"
                      size="md"
                      isLoading={deleteSubmitting}
                      leftIcon={<Trash2 className="w-3.5 h-3.5" />}
                      className="w-full sm:w-auto h-9 text-xs font-semibold bg-[#9A3B3B] text-white hover:bg-[#832E2E]"
                    >
                      Confirm Permanent Deletion
                    </Button>
                  </div>
                </form>
              )}
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
