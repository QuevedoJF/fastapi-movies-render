import os
from datetime import datetime, timedelta, timezone
from jwt import encode, decode

# En producción la clave se toma de la variable de entorno SECRET_KEY (Render la genera).
SECRET_KEY = os.getenv('SECRET_KEY', 'mi_clave_secreta')
EXPIRA_MINUTOS = int(os.getenv('TOKEN_EXPIRE_MINUTES', '120'))


def createToken(data: dict) -> str:
    payload = dict(data)
    payload['exp'] = datetime.now(timezone.utc) + timedelta(minutes=EXPIRA_MINUTOS)
    token: str = encode(payload=payload, key=SECRET_KEY, algorithm='HS256')
    return token


def validateToken(token: str) -> dict:
    # Lanza jwt.InvalidTokenError / ExpiredSignatureError si el token no es válido;
    # BearerJWT las convierte en una respuesta 401.
    data: dict = decode(token, key=SECRET_KEY, algorithms=['HS256'])
    return data
