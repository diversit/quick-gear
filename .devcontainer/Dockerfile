FROM node:20-bookworm-slim

# System dependencies
RUN apt-get update && apt-get install -y \
    git \
    curl \
    wget \
    unzip \
    procps \
    ca-certificates \
    && rm -rf /var/lib/apt/lists/*

# Install Claude Code CLI
RUN npm install -g @anthropic-ai/claude-code

# Create non-root user (required by claude --dangerously-skip-permissions)
RUN useradd -m -s /bin/bash -u 1000 dev \
    && mkdir -p /workspace \
    && chown dev:dev /workspace

USER dev
WORKDIR /workspace
