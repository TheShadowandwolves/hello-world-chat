import { useState, type FormEvent } from 'react';
import { api } from '../../lib/api';
import { Button, Field, Icon, ErrorNotice } from '../../components/ui';
export default function AuthPage({ ready, demoEnabled, minimumAge }: {
    ready: () => Promise<void>;
    demoEnabled: boolean;
    minimumAge: number;
}) { const [signup, setSignup] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState(''); async function submit(e: FormEvent<HTMLFormElement>) { e.preventDefault(); setBusy(true); setError(''); try {
    await api(signup ? '/api/signup' : '/api/login', Object.fromEntries(new FormData(e.currentTarget)));
    await ready();
}
catch (e) {
    setError(e instanceof Error ? e.message : 'Could not sign in.');
}
finally {
    setBusy(false);
} } async function demo() { setBusy(true); setError(''); try {
    await api('/api/demo', {});
    await ready();
}
catch (e) {
    setError(e instanceof Error ? e.message : 'Demo unavailable.');
}
finally {
    setBusy(false);
} } return <main className="auth-page"><section className="auth-story"><a className="wordmark" href="/" aria-label="HWC home"><img src="/assets/mark.svg" alt=""/><span>hwc<span className="brand-dot">.</span></span></a><div className="auth-story-body"><p className="eyebrow">HELLO WORLD CHAT</p><h1>Life happens<br />between<br /><em>hellos.</em></h1><p>A place for your people.<br />The everyday messages, shared memories,<br />and conversations worth keeping.</p></div><div className="auth-story-foot"><span className="little-line"/><p>Less noise.<br /><strong>More us.</strong></p></div></section><section className="auth-entry"><div className="auth-entry-inner"><span className="auth-kicker"><Icon name="lock" size={16}/> YOUR OWN LITTLE WORLD</span><h2>{signup ? 'Make yourself at home.' : 'Hello, you.'}</h2><p>{new URLSearchParams(location.search).has('invite') ? 'A familiar face has invited you. Sign in to meet them here.' : signup ? 'A few details, and you’re ready to say hello.' : 'Your people are one hello away.'}</p><form className="form-stack" onSubmit={e => void submit(e)}>{signup && <Field label="Your name"><input name="name" autoComplete="name" maxLength={60} required placeholder="What should we call you?"/></Field>}<Field label="Email address"><input name="email" type="email" autoComplete="email" maxLength={254} required placeholder="you@example.com"/></Field><Field label="Password" hint={signup ? 'At least 12 characters. Make it a good one.' : undefined}><input name="password" type="password" autoComplete={signup ? 'new-password' : 'current-password'} minLength={signup ? 12 : 1} maxLength={128} required placeholder="Your password"/></Field>{signup && <Field label="Date of birth" hint={`This development app supports ages ${minimumAge}+. A birthday does not verify adult status.`}><input name="dob" type="date" required max={new Date().toISOString().slice(0, 10)}/></Field>}{error && <ErrorNotice message={error}/>}<Button disabled={busy}>{busy ? 'Just a moment…' : signup ? 'Create my account' : 'Come on in'}<Icon name="arrow" size={18}/></Button></form>{demoEnabled && <><div className="auth-divider"><span>OR GET TO KNOW THE PLACE</span></div><Button variant="secondary" disabled={busy} onClick={() => void demo()}>Explore the local demo<Icon name="arrow" size={18}/></Button></>}<p className="auth-switch">{signup ? 'Already one of us?' : 'New around here?'} <button onClick={() => { setSignup(!signup); setError(''); }}>{signup ? 'Sign in' : 'Create an account'}</button></p><p className="auth-footnote">Local development · fictional demo people.<br />Age assurance and moderation are required before a real launch.</p></div></section></main>; }
