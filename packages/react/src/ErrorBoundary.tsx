import React, { Component, ErrorInfo, ReactNode } from "react";
import { EventEmitter, parseErrorFrames } from "@traceora/core";
import { useTraceora } from "./TraceoraProvider";

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
  emitter: EventEmitter;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

class ErrorBoundaryCore extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    if (!this.props.emitter.enabled) return;
    this.props.emitter.emit({
      type: "ERROR",
      source: "React.ErrorBoundary",
      metadata: {
        frames: parseErrorFrames(error),
        message: error.message,
        stack: error.stack,
        componentStack: errorInfo.componentStack,
      },
    });
  }

  public render() {
    if (this.state.hasError) {
      if (!this.props.emitter.enabled && this.props.fallback === undefined)
        throw this.state.error;
      return (
        this.props.fallback ?? (
          <div
            style={{
              padding: "20px",
              background: "#ffe3e3",
              color: "#c92a2a",
              borderRadius: "8px",
              border: "1px solid #ffa8a8",
              margin: "10px 0",
            }}
          >
            <h2>Component crashed</h2>
            <p>
              <strong>{this.state.error?.message}</strong>
            </p>
            <button
              onClick={() => this.setState({ hasError: false, error: null })}
            >
              Try again
            </button>
          </div>
        )
      );
    }

    return this.props.children;
  }
}

/**
 * Wraps children in a React Error Boundary that automatically logs crashes to Traceora.
 */
export const TraceoraErrorBoundary: React.FC<Omit<Props, "emitter">> = (
  props,
) => {
  const emitter = useTraceora();
  return <ErrorBoundaryCore {...props} emitter={emitter} />;
};
