# Actividad 2 (Tema 4) · Despliegue y consumo de API con FastAPI

API REST de películas (FastAPI + SQLAlchemy + JWT) desplegada en **Render**, y un frontend en HTML/CSS/JavaScript puro que la consume con `fetch` y token JWT.

| Recurso | Enlace |
|---|---|
| API en producción | https://fastapi-movies-api-quevedo.onrender.com |
| Documentación Swagger | https://fastapi-movies-api-quevedo.onrender.com/docs |
| Frontend en producción | https://fastapi-movies-frontend-quevedo.onrender.com |
| Repositorio | https://github.com/QuevedoJF/fastapi-movies-render |

## Estructura

```
.
├── backend/            API FastAPI
│   ├── main.py         Rutas, CORS, dependencia BearerJWT
│   ├── user_jwt.py     Creación y validación de tokens (PyJWT, expiración 2 h)
│   ├── bd/database.py  Motor SQLAlchemy (SQLite, check_same_thread=False)
│   ├── models/movie.py Modelo ORM Movie
│   ├── requirements.txt
│   └── Procfile        Arranque con $PORT (alternativa a render.yaml)
├── frontend/           Cliente web (sin build)
│   ├── index.html
│   ├── styles.css
│   ├── app.js          Login JWT + CRUD con fetch
│   └── config.js       URL base de la API (local / producción)
└── render.yaml         Blueprint de Render (API + sitio estático)
```

## Endpoints

| Método | Ruta | Protegida | Descripción |
|---|---|---|---|
| POST | `/login` | No | Devuelve el token JWT (`admin@gmail.com` / `admin`) |
| GET | `/movies` | Sí | Lista todas las películas |
| GET | `/movies/{id}` | No | Busca por ID |
| GET | `/movies/?category=...` | No | Filtra por categoría |
| POST | `/movies` | Sí | Crea una película |
| PUT | `/movies/{id}` | Sí | Modifica una película |
| DELETE | `/movies/{id}` | Sí | Elimina una película |

Respuestas de seguridad: sin header `Authorization` → **401** (`Not authenticated`); token inválido o expirado → **401** (`Token inválido o expirado`); token válido de otro usuario → **403**.

## Ejecutar en local

```bash
cd backend
python -m venv venv
venv\Scripts\activate          # Windows  (Linux/Mac: source venv/bin/activate)
pip install -r requirements.txt
uvicorn main:app --reload
```

Abre `frontend/index.html` en el navegador y en **URL de la API** escribe `http://127.0.0.1:8000` (o cambia `DEFAULT_API_URL` en `frontend/config.js`).

## Despliegue en Render

1. *New → Blueprint* y selecciona este repositorio; Render lee `render.yaml`.
2. Se crean dos servicios: `fastapi-movies-api-quevedo` (Python) y `fastapi-movies-frontend-quevedo` (sitio estático).
3. `SECRET_KEY` se genera automáticamente. Arranque: `uvicorn main:app --host 0.0.0.0 --port $PORT`.

> En el plan gratuito el servicio se duerme tras 15 min sin uso (la primera petición tarda ~50 s) y el disco es efímero: SQLite se reinicia en cada despliegue y se cargan 2 películas de ejemplo.
