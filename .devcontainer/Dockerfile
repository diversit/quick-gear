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

# Use the existing 'node' user from the base image (uid 1000)
# Required: claude --dangerously-skip-permissions refuses to run as root
RUN mkdir -p /workspace && chown node:node /workspace

USER node
WORKDIR /workspace
