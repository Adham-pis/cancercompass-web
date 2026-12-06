/* Where the shared CancerCompass database lives (Supabase project settings → API).
   Both values are meant to be public: the database's row-level security rules decide
   what each signed-in person can see and change. Never put a service-role or secret key here. */
window.CC_CONFIG = {
  supabaseUrl: 'https://dczqorxkdhysjwzffwmu.supabase.co',
  supabaseAnonKey: 'sb_publishable_G0lySPKBg4lYdhCAPpI2bA_R-zsOzSn', // publishable key: safe in a browser
};
