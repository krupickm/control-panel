FROM python:3.12-slim
RUN pip install --no-cache-dir "paho-mqtt>=2.0"
COPY fake_device.py /app/fake_device.py
CMD ["python", "-u", "/app/fake_device.py"]
