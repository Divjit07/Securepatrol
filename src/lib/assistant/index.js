// Web binding for the ops assistant. The engine itself lives in
// supabase/functions/_shared/assistant so the Telegram bot edge function runs
// the exact same intents. Here it uses the signed-in user's RLS-scoped client,
// so row security limits results to the admin's own sites (siteIds: null).
import { supabase } from '../supabase.js'
import { createAssistant, SUGGESTIONS } from '../../../supabase/functions/_shared/assistant/engine.js'

const assistant = createAssistant({ db: supabase, role: 'admin', siteIds: null })

export const ask = assistant.ask
export { SUGGESTIONS }
