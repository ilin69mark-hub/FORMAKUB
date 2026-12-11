"use client";

import { Component, type ReactNode } from "react";

interface Props {
  children: ReactNode;
  onError?: () => void;
  fallback?: ReactNode;
}

interface State {
  failed: boolean;
}

export class RenderBoundary extends Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch() {
    this.props.onError?.();
  }

  render() {
    if (this.state.failed) return this.props.fallback ?? null;
    return this.props.children;
  }
}
