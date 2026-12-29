FROM python:3.11-slim

WORKDIR /app

RUN pip install --no-cache-dir --upgrade pip

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

RUN chmod +x start.sh
RUN groupadd -g 10001 app && useradd -u 10001 -g app -m app \
    && mkdir -p /tmp/uploads /tmp/guest /tmp/results \
    && chown -R app:app /tmp/uploads /tmp/guest /tmp/results
USER 10001:10001

CMD ["./start.sh"]
