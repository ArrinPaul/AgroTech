import i18n from "../i18n";
import { reportError } from "../lib/reportError";
import { Component, type ErrorInfo, type ReactNode } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";

interface Props {
    children: ReactNode;
}

interface State {
    hasError: boolean;
    error: Error | null;
}

export default class ErrorBoundary extends Component<Props, State> {
    constructor(props: Props) {
        super(props);
        this.state = { hasError: false, error: null };
    }

    static getDerivedStateFromError(error: Error): State {
        return { hasError: true, error };
    }

    componentDidCatch(error: Error, errorInfo: ErrorInfo) {
        console.error("ErrorBoundary caught:", error, errorInfo);
        reportError(error, "boundary");
    }

    handleReset = () => {
        this.setState({ hasError: false, error: null });
    };

    render() {
        if (this.state.hasError) {
            return (
                <div className="min-h-screen flex items-center justify-center p-6" style={{ background: "var(--bg-primary)" }}>
                    <div className="card max-w-md w-full p-8 text-center">
                        <div
                            className="w-12 h-12 rounded-md border flex items-center justify-center mx-auto mb-4"
                            style={{
                                background: "var(--status-danger-bg)",
                                borderColor: "var(--status-danger-border)",
                                color: "var(--status-danger-text)",
                            }}
                        >
                            <AlertTriangle size={22} aria-hidden="true" />
                        </div>
                        <h1 className="text-xl font-semibold mb-2" style={{ color: "var(--text-primary)" }}>{i18n.t("errors.boundaryTitle")}</h1>
                        <p className="text-sm mb-6 leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                            {i18n.t("errors.boundaryBody")}
                        </p>
                        {this.state.error && (
                            <div
                                className="rounded-md p-3.5 mb-6 text-left border"
                                style={{
                                    background: "var(--status-danger-bg)",
                                    borderColor: "var(--status-danger-border)",
                                }}
                            >
                                <p className="text-xs font-semibold mb-1" style={{ color: "var(--status-danger-text)" }}>{i18n.t("errors.details")}</p>
                                <p className="text-xs font-mono break-all leading-relaxed" style={{ color: "var(--status-danger-text)" }}>
                                    {this.state.error.message}
                                </p>
                            </div>
                        )}
                        <div className="flex gap-3 justify-center">
                            <button
                                onClick={this.handleReset}
                                className="btn btn-primary flex items-center gap-2"
                            >
                                <RefreshCw size={15} /> {i18n.t("errors.tryAgain")}
                            </button>
                            <button
                                onClick={() => window.location.reload()}
                                className="btn btn-secondary"
                            >
                                {i18n.t("errors.refreshPage")}
                            </button>
                        </div>
                    </div>
                </div>
            );
        }

        return this.props.children;
    }
}
