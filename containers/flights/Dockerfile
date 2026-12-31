FROM python:3.14-slim-bookworm

RUN pip install --no-cache-dir "mfr24[api]==0.1.0"
USER 65534:65534
EXPOSE 8000
CMD ["mfr24", "serve", "--host", "0.0.0.0", "--port", "8000", "--no-cache"]
