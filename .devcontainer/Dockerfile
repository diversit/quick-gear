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

# Set working directory
WORKDIR /workspace
