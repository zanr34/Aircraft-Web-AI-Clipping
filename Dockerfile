FROM node:22-slim AS motion-assets
WORKDIR /build
COPY package.json ./
COPY scripts/install-motion.cjs ./scripts/
RUN npm install --omit=dev --ignore-scripts --no-audit --no-fund --no-package-lock && npm run motion:install

FROM python:3.11-slim
ENV PYTHONUNBUFFERED=1 AIRCRAFT_HOSTED=1 AIRCRAFT_MODEL=tiny HF_HOME=/app/model_cache
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg fonts-liberation ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY requirements-ai.txt .
RUN pip install --no-cache-dir -r requirements-ai.txt
RUN useradd --create-home aircraft && mkdir -p /app/workspace_data /app/model_cache && chown -R aircraft:aircraft /app
COPY --chown=aircraft:aircraft server.py accounts.py jobs.py integrations.py local_engine.py local_llm.py index.html studio.html ./
COPY --chown=aircraft:aircraft css ./css
COPY --chown=aircraft:aircraft js ./js
COPY --from=motion-assets --chown=aircraft:aircraft /build/js/vendor ./js/vendor
USER aircraft
EXPOSE 10000
CMD ["python","server.py"]
