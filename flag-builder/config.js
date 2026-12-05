// Supabase settings. Leave empty and the game works without names.
// Where to find them: Supabase dashboard → your project → Project Settings → API Keys (and Data API for the URL).
//
// The PUBLISHABLE key (sb_publishable_…) is meant to be public: everyone can read this file.
// What players may do is decided by Row Level Security in supabase.sql, not by hiding the key.
// NEVER put the SECRET key (sb_secret_…) here.

export const SUPABASE_URL = 'https://hqkctvcfwjxdrgcahuvp.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_842YCbm1wmy3k3eF54OQag_A1ZH93O5'; // like 'sb_publishable_…'
