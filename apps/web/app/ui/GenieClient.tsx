'use client';

import { useEffect, useState } from 'react';
import { DefaultChatTransport } from 'ai';
import { useChat } from '@ai-sdk/react';
import { toolDetails, toolSummary } from '../../lib/presentation';

type Profile = { id: string; email: string; address: string; lat: number; lng: number; city: string; diet: 'veg' | 'jain' | 'eggetarian' | 'nonveg'; allergens: string[]; budget: number };
type ProfileDraft = Omit<Partial<Profile>, 'allergens'> & { allergens?: string | string[] };
type Cart = { id: string; userId: string; restaurantId: string; restaurantName?: string; items: Array<{ id: string; dishId: string; dishName?: string; quantity: number; unitPrice: number }> } | null;
type Part = { type?: string; text?: string; state?: string; output?: unknown };
const blankProfile = { address: '', lat: '12.9716', lng: '77.5946', city: 'Bengaluru', diet: 'veg', allergens: '', budget: '1000' };

async function jsonRequest(path: string, init?: RequestInit) {
  const response = await fetch(path, { ...init, headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) } });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? 'Request failed');
  return data;
}

function Auth({ onAuthed }: { onAuthed: (profile: Profile) => void }) {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState(''); const [password, setPassword] = useState(''); const [profile, setProfile] = useState(blankProfile); const [error, setError] = useState('');
  async function submit(event: React.FormEvent) {
    event.preventDefault(); setError('');
    try {
      const body = mode === 'login' ? { email, password } : { email, password, address: profile.address, lat: Number(profile.lat), lng: Number(profile.lng), city: profile.city, diet: profile.diet, allergens: profile.allergens.split(',').map((item) => item.trim()).filter(Boolean), budget: Number(profile.budget) };
      await jsonRequest(`/api/auth/${mode}`, { method: 'POST', body: JSON.stringify(body) }); onAuthed((await jsonRequest('/api/profile')).user);
    } catch (err) { setError(err instanceof Error ? err.message : 'Unable to authenticate'); }
  }
  return <main className="auth main"><div className="header"><div><h1>Genie</h1><p>Safe, conversational food ordering.</p></div></div><form className="form" onSubmit={submit}><h2>{mode === 'login' ? 'Log in' : 'Create your account'}</h2><input required type="email" placeholder="Email" value={email} onChange={(event) => setEmail(event.target.value)} /><input required type="password" placeholder="Password" value={password} onChange={(event) => setPassword(event.target.value)} />{mode === 'signup' && <><input required placeholder="Delivery address" value={profile.address} onChange={(event) => setProfile({ ...profile, address: event.target.value })} /><input required placeholder="City" value={profile.city} onChange={(event) => setProfile({ ...profile, city: event.target.value })} /><select value={profile.diet} onChange={(event) => setProfile({ ...profile, diet: event.target.value as typeof profile.diet })}><option value="veg">Vegetarian</option><option value="jain">Jain</option><option value="eggetarian">Eggetarian</option><option value="nonveg">Non-vegetarian</option></select><input placeholder="Allergens, comma separated" value={profile.allergens} onChange={(event) => setProfile({ ...profile, allergens: event.target.value })} /><input required type="number" placeholder="Budget" value={profile.budget} onChange={(event) => setProfile({ ...profile, budget: event.target.value })} /></>}<button className="primary" type="submit">{mode === 'login' ? 'Log in' : 'Sign up'}</button>{error && <p role="alert">{error}</p>}<button type="button" onClick={() => setMode(mode === 'login' ? 'signup' : 'login')}>{mode === 'login' ? 'Need an account?' : 'Already have an account?'}</button></form></main>;
}

function CartPanel({ cart, error, onRefresh }: { cart: Cart; error: string; onRefresh: () => void }) {
  const total = cart?.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0) ?? 0;
  return <aside className="panel"><h2>Live cart</h2>{!cart || cart.items.length === 0 ? <p className="cart-empty">Your cart is empty.</p> : <><p className="cart-restaurant">{cart.restaurantName ?? 'Restaurant'}</p>{cart.items.map((item) => <div className="cart-item" key={item.id}><span>{item.dishName ?? 'Dish'} × {item.quantity}</span><strong>₹{item.quantity * item.unitPrice}</strong></div>)}<div className="cart-total"><span>Total</span><span>₹{total}</span></div><p className="cart-empty">Ask Genie to preview your order. Placement requires your next explicit confirmation.</p></>}{error && <p role="alert">{error}</p>}<button type="button" onClick={onRefresh}>Refresh cart</button></aside>;
}

export default function GenieClient() {
  const [profile, setProfile] = useState<Profile | null>(null); const [cart, setCart] = useState<Cart>(null); const [cartError, setCartError] = useState(''); const [profileOpen, setProfileOpen] = useState(false); const [profileDraft, setProfileDraft] = useState<ProfileDraft>({});
  const { messages, sendMessage, setMessages, status, error } = useChat({ id: profile?.id ?? 'anonymous', transport: new DefaultChatTransport({ api: '/api/chat' }) });
  const refresh = async () => { try { const data = await jsonRequest('/api/cart'); setCart(data.cart ?? null); setCartError(''); } catch (err) { setCartError(err instanceof Error ? err.message : 'Unable to refresh cart'); } };
  useEffect(() => { jsonRequest('/api/profile').then((data) => { setProfile(data.user); setProfileDraft(data.user); refresh(); }).catch(() => setProfile(null)); }, []);
  useEffect(() => { if (status === 'ready') refresh(); }, [status]);
  if (!profile) return <Auth onAuthed={(value) => { setMessages([]); setCart(null); setCartError(''); setProfile(value); setProfileDraft(value); refresh(); }} />;
  const submit = (event: React.FormEvent<HTMLFormElement>) => { event.preventDefault(); const input = new FormData(event.currentTarget).get('message')?.toString().trim(); if (input) { sendMessage({ text: input }); event.currentTarget.reset(); } };
  async function saveProfile(event: React.FormEvent) { event.preventDefault(); try { const data = await jsonRequest('/api/profile', { method: 'PATCH', body: JSON.stringify({ ...profileDraft, lat: Number(profileDraft.lat), lng: Number(profileDraft.lng), budget: Number(profileDraft.budget), allergens: typeof profileDraft.allergens === 'string' ? profileDraft.allergens.split(',').map((item) => item.trim()).filter(Boolean) : profileDraft.allergens }) }); setProfile(data.user); setProfileDraft(data.user); setProfileOpen(false); } catch (err) { alert(err instanceof Error ? err.message : 'Unable to update profile'); } }
  const logout = () => { fetch('/api/auth/logout', { method: 'POST' }).then(() => { setMessages([]); setCart(null); setCartError(''); setProfile(null); }); };
  return <main className="shell"><section className="main"><header className="header"><div><h1>Genie</h1><p>Hi {profile.email}. Tell me what you feel like eating.</p></div><button type="button" onClick={() => setProfileOpen(!profileOpen)}>Edit profile</button></header>{profileOpen && <form className="form" style={{ padding: '18px 30px', borderBottom: '1px solid #eee8dc' }} onSubmit={saveProfile}><input value={profileDraft.address ?? ''} onChange={(event) => setProfileDraft({ ...profileDraft, address: event.target.value })} placeholder="Address" /><input value={profileDraft.city ?? ''} onChange={(event) => setProfileDraft({ ...profileDraft, city: event.target.value })} placeholder="City" /><select value={profileDraft.diet ?? 'veg'} onChange={(event) => setProfileDraft({ ...profileDraft, diet: event.target.value as Profile['diet'] })}><option value="veg">Vegetarian</option><option value="jain">Jain</option><option value="eggetarian">Eggetarian</option><option value="nonveg">Non-vegetarian</option></select><input value={Array.isArray(profileDraft.allergens) ? profileDraft.allergens.join(', ') : profileDraft.allergens ?? ''} onChange={(event) => setProfileDraft({ ...profileDraft, allergens: event.target.value })} placeholder="Allergens, comma separated" /><input type="number" value={profileDraft.budget ?? 1000} onChange={(event) => setProfileDraft({ ...profileDraft, budget: Number(event.target.value) })} placeholder="Budget" /><button className="primary" type="submit">Save profile</button></form>}<div className="messages">{messages.length === 0 && <p className="cart-empty">Try “find a vegetarian dinner under ₹500” or “make it two”.</p>}{messages.map((message) => <div key={message.id}>{message.parts.map((part, index) => { const item = part as Part; if (item.type === 'text') return <div className={`message ${message.role}`} key={`${message.id}-text-${index}`}>{item.text}</div>; if (item.type?.startsWith('tool-')) { const name = item.type.replace('tool-', ''); return <details className="tool" key={`${message.id}-${name}-${index}`}><summary>{toolSummary(name, item.state, item.output)}</summary>{item.state === 'output-available' && <div className="tool-details">{toolDetails(name, item.output)}</div>}</details>; } return null; })}</div>)}</div><form className="composer" onSubmit={submit}><input name="message" disabled={status === 'submitted' || status === 'streaming'} placeholder="Ask Genie…" autoComplete="off" /><button className="primary" type="submit">Send</button></form>{error && <p role="alert" style={{ padding: '0 30px 20px' }}>{error.message}</p>}<button type="button" onClick={logout}>Log out</button></section><CartPanel cart={cart} error={cartError} onRefresh={refresh} /></main>;
}
