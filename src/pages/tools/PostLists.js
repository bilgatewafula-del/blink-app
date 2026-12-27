// Saved posts and Memories. Both use existing tables only.
import { useCallback, useEffect, useState } from 'react';
import PostCard from '../../components/PostCard';
import { supabase } from '../../lib/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import { isMemory } from '../../lib/tools';
import ToolShell, { Note, button } from './ToolShell';

const SELECT = '*, users(id, username, display_name, avatar_url, country, is_verified)';

async function loadSaved(userId) {
  const { data: saves, error } = await supabase.from('saved_posts').select('post_id').eq('user_id', userId).limit(100);
  if (error) throw error;
  const ids = (saves || []).map((s) => s.post_id);
  if (!ids.length) return [];
  const { data, error: e2 } = await supabase.from('posts').select(SELECT).in('id', ids).is('video_url', null).order('created_at', { ascending: false });
  if (e2) throw e2;
  return data || [];
}

async function loadMemories(userId) {
  const { data, error } = await supabase.from('posts').select(SELECT).eq('user_id', userId).eq('is_draft', false)
    .neq('status', 'deleted').is('video_url', null).order('created_at', { ascending: false }).limit(500);
  if (error) throw error;
  return (data || []).filter((p) => isMemory(p.created_at));
}

function PostList({ title, load, empty }) {
  const { user } = useAuth();
  const [posts, setPosts] = useState(null);
  const [failed, setFailed] = useState(false);
  const refresh = useCallback(() => {
    setFailed(false);
    load(user.id).then(setPosts).catch(() => setFailed(true));
  }, [load, user.id]);
  useEffect(() => { refresh(); }, [refresh]);

  return (
    <ToolShell title={title}>
      {failed ? <Note>Couldn’t load. <button className={`${button} ml-2`} onClick={refresh}>Retry</button></Note>
        : !posts ? <Note>Loading…</Note>
        : !posts.length ? <Note>{empty}</Note>
        : posts.map((p) => <PostCard key={p.id} post={p} currentUser={user} onRefresh={refresh} />)}
    </ToolShell>
  );
}

export const SavedPosts = () => <PostList title="Saved posts" load={loadSaved} empty="Posts you save will appear here. B-Flash videos stay in B-Flash." />;
export const Memories = () => <PostList title="Memories" load={loadMemories} empty="Nothing from this day in an earlier month yet." />;
