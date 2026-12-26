import { supabase } from '@/lib/supabase'; // update this to match your actual supabase client path

export type GamingEventRsvp = {
user_id: string;
profiles?: {
username?: string | null;
display_name?: string | null;
} | null;
};

export type GamingEvent = {
id: string;
community_id: string;
created_by: string;
title: string;
description: string | null;
starts_at: string;
location: string | null;
gaming_event_rsvps?: GamingEventRsvp[];
};


export async function fetchUpcomingEvents(communityId?: string) {
let query = supabase
.from('gaming_events')
.select('*, gaming_event_rsvps(user_id, profiles(username, display_name))')
.gte('starts_at', new Date().toISOString())
.order('starts_at', { ascending: true });

if (communityId) {
query = query.eq('community_id', communityId);
}

const { data, error } = await query;
if (error) throw error;
return data as GamingEvent[];
}

export async function createGamingEvent(input: {
community_id: string;
title: string;
description?: string;
starts_at: string; // ISO string
location?: string;
}) {
const { data: { user } } = await supabase.auth.getUser();
if (!user) throw new Error('You must be signed in to create an event.');

const { data, error } = await supabase
.from('gaming_events')
.insert({ ...input, created_by: user.id })
.select()
.single();

if (error) throw error;
return data as GamingEvent;
}

export async function toggleEventRsvp(eventId: string, isCurrentlyGoing: boolean) {
const { data: { user } } = await supabase.auth.getUser();
if (!user) throw new Error('You must be signed in to RSVP.');

if (isCurrentlyGoing) {
const { error } = await supabase
.from('gaming_event_rsvps')
.delete()
.eq('event_id', eventId)
.eq('user_id', user.id);
if (error) throw error;
return false;
}

const { error } = await supabase
.from('gaming_event_rsvps')
.insert({ event_id: eventId, user_id: user.id });
if (error) throw error;
return true;
}
export async function deleteGamingEvent(eventId: string) {
const { error } = await supabase
.from('gaming_events')
.delete()
.eq('id', eventId);
if (error) throw error;
}