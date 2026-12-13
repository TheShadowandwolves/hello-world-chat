import type { ButtonHTMLAttributes, ReactNode } from 'react';
import type { Person } from '../lib/types';
import { paths } from './icons';
export function Icon({ name, size = 20, className = '' }: {
    name: string;
    size?: number;
    className?: string;
}) { return <svg className={`icon ${className}`} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name] || paths.chat}/></svg>; }
export function Avatar({ person, size = 'md' }: {
    person: Pick<Person, 'name' | 'avatar' | 'color'> & Partial<Person>;
    size?: 'sm' | 'md' | 'lg';
}) { return <span className={`avatar avatar-${size} tone-${person.color || 'purple'}`} aria-hidden="true">{person.photo ? <img src={person.photo.url} alt=""/> : /[^A-Za-z0-9\s]/.test(person.avatar || '') ? <Icon name="people" size={size === 'lg' ? 30 : 20}/> : person.avatar || person.name.slice(0, 2)}</span>; }
export function Button({ variant = 'primary', className = '', children, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
    children: ReactNode;
}) { return <button className={`button button-${variant} ${className}`} {...props}>{children}</button>; }
export function Field({ label, children, hint }: {
    label: string;
    children: ReactNode;
    hint?: string;
}) { return <label className="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>; }
export function EmptyState({ title, description, children }: {
    title: string;
    description: string;
    children?: ReactNode;
}) { return <div className="empty-state"><span className="empty-mark"><Icon name="chat" size={30}/></span><h2>{title}</h2><p>{description}</p>{children}</div>; }
export function PageHeading({ eyebrow, title, description, action }: {
    eyebrow?: string;
    title: string;
    description: string;
    action?: ReactNode;
}) { return <header className="page-heading"><div>{eyebrow && <p className="eyebrow">{eyebrow}</p>}<h1>{title}</h1><p>{description}</p></div>{action}</header>; }
export function ErrorNotice({ message }: {
    message: string;
}) { return <p className="error-notice" role="alert"><Icon name="info" size={17}/>{message}</p>; }
