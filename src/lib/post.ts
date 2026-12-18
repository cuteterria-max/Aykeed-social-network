import { supabase } from './supabase';
import type { Comment } from './supabase';

export async function fetchComments(postId: string): Promise<{ comments: Comment[] }> {
const { data, error } = await supabase
.from('comments')
.select(id, post_id, user_id, parent_id, body, created_at, profiles ( id, username, full_name, avatar_url ))
.eq('post_id', postId)
.order('created_at', { ascending: true });

if (error) {
throw error;
}

return {
comments: (data ?? []) as Comment[],
};
}