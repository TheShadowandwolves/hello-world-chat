import { Component, type ReactNode } from 'react';
export class ErrorBoundary extends Component<{
    children: ReactNode;
}, {
    failed: boolean;
}> {
    state = { failed: false };
    static getDerivedStateFromError() { return { failed: true }; }
    render() { return this.state.failed ? <main className="fatal-error"><h1>Let’s find our way back.</h1><p>This screen couldn’t open. Your saved moments are still on the server.</p><button className="button button-primary" onClick={() => location.reload()}>Reload HWC</button></main> : this.props.children; }
}
