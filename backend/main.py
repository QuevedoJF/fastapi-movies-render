from fastapi import FastAPI, Path, Query, Request, HTTPException, Depends
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse, JSONResponse
from fastapi.security import HTTPBearer
from fastapi.encoders import jsonable_encoder
from pydantic import BaseModel, Field
from typing import Optional
import os

from user_jwt import createToken, validateToken
from bd.database import Session, engine, Base
from models.movie import Movie as ModelMovie


app = FastAPI(
    title='Aprendiendo FastApi',
    description='API de películas con JWT y SQLAlchemy, desplegada en la nube (Actividad 2, Tema 4)',
    version='0.0.2'
)

# --- CORS: permite que el frontend (otro origen) consuma la API desde el navegador ---
# ALLOWED_ORIGINS se puede definir en Render como lista separada por comas; por defecto '*'.
origenes = [o.strip() for o in os.getenv('ALLOWED_ORIGINS', '*').split(',') if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origenes,
    allow_credentials=False,   # el token viaja en el header Authorization, no en cookies
    allow_methods=['*'],
    allow_headers=['*'],
)

Base.metadata.create_all(bind=engine)


def cargar_datos_iniciales():
    """En Render el disco gratuito es efímero: si la tabla está vacía se cargan 2 películas de ejemplo."""
    db = Session()
    try:
        if db.query(ModelMovie).count() == 0:
            db.add_all([
                ModelMovie(title='Avatar', overview='Un marine en el planeta Pandora',
                           year=2009, rating=7.8, category='Accion'),
                ModelMovie(title='Coco', overview='Un niño viaja a la tierra de los muertos',
                           year=2017, rating=8.4, category='Animacion'),
            ])
            db.commit()
    finally:
        db.close()


cargar_datos_iniciales()


class BearerJWT(HTTPBearer):
    """Valida el token del header Authorization: Bearer <token>.
    - Sin header -> lo rechaza HTTPBearer ('Not authenticated')
    - Token inválido, alterado o expirado -> 401
    - Token válido pero de otro usuario -> 403
    """
    async def __call__(self, request: Request):
        auth = await super().__call__(request)
        try:
            data = validateToken(auth.credentials)
        except Exception:
            raise HTTPException(status_code=401, detail='Token inválido o expirado',
                                headers={'WWW-Authenticate': 'Bearer'})
        if data.get('email') != 'admin@gmail.com':
            raise HTTPException(status_code=403, detail='Credenciales incorrectas')
        return data


class User(BaseModel):
    email: str
    password: str


class Movie(BaseModel):
    id: Optional[int] = None
    title: str = Field(default='Titulo de la pelicula', min_length=5, max_length=60)
    overview: str = Field(default='Descripcion de la pelicula', min_length=15, max_length=60)
    year: int = Field(default=2023)
    rating: float = Field(ge=1, le=10)
    category: str = Field(default='Aqui va la categoria', min_length=3, max_length=15)


@app.post('/login', tags=['authentication'])
def login(user: User):
    if user.email == 'admin@gmail.com' and user.password == 'admin':
        token: str = createToken({'email': user.email})
        return JSONResponse(content=token)
    return JSONResponse(status_code=401, content={'message': 'Credenciales incorrectas'})


@app.get('/', tags=['inicio'])
def read_root():
    return HTMLResponse('<h2>Hola mundo!</h2><p>API de películas en línea. '
                        'Documentación: <a href="/docs">/docs</a></p>')


@app.get('/health', tags=['inicio'])
def health():
    return {'status': 'ok'}


@app.get('/movies', tags=['Movies'], dependencies=[Depends(BearerJWT())])
def get_movies():
    db = Session()
    try:
        data = db.query(ModelMovie).order_by(ModelMovie.id).all()
        return JSONResponse(content=jsonable_encoder(data))
    finally:
        db.close()


@app.get('/movies/{id}', tags=['Movies'], status_code=200)
def get_movie(id: int = Path(ge=1)):
    db = Session()
    try:
        data = db.query(ModelMovie).filter(ModelMovie.id == id).first()
        if not data:
            return JSONResponse(status_code=404, content={'message': 'Recurso no encontrado'})
        return JSONResponse(status_code=200, content=jsonable_encoder(data))
    finally:
        db.close()


@app.get('/movies/', tags=['Movies'])
def get_movies_by_category(category: str = Query(min_length=3, max_length=15)):
    db = Session()
    try:
        data = db.query(ModelMovie).filter(ModelMovie.category == category).all()
        return JSONResponse(content=jsonable_encoder(data))
    finally:
        db.close()


@app.post('/movies', tags=['Movies'], status_code=201, dependencies=[Depends(BearerJWT())])
def create_movie(movie: Movie):
    db = Session()
    try:
        datos = movie.model_dump(exclude={'id'})
        newMovie = ModelMovie(**datos)
        db.add(newMovie)
        db.commit()
        db.refresh(newMovie)
        return JSONResponse(status_code=201, content={'message': 'Se ha cargado una nueva pelicula',
                                                      'movie': jsonable_encoder(newMovie)})
    finally:
        db.close()


@app.put('/movies/{id}', tags=['Movies'], status_code=200, dependencies=[Depends(BearerJWT())])
def update_movie(movie: Movie, id: int = Path(ge=1)):
    db = Session()
    try:
        data = db.query(ModelMovie).filter(ModelMovie.id == id).first()
        if not data:
            return JSONResponse(status_code=404, content={'message': 'Recurso no encontrado'})
        data.title = movie.title
        data.overview = movie.overview
        data.year = movie.year
        data.rating = movie.rating
        data.category = movie.category
        db.commit()
        db.refresh(data)
        return JSONResponse(status_code=200, content={'message': 'Se ha modificado la pelicula',
                                                      'movie': jsonable_encoder(data)})
    finally:
        db.close()


@app.delete('/movies/{id}', tags=['Movies'], status_code=200, dependencies=[Depends(BearerJWT())])
def delete_movie(id: int = Path(ge=1)):
    db = Session()
    try:
        data = db.query(ModelMovie).filter(ModelMovie.id == id).first()
        if not data:
            return JSONResponse(status_code=404, content={'message': 'Recurso no encontrado'})
        deleted = jsonable_encoder(data)
        db.delete(data)
        db.commit()
        return JSONResponse(status_code=200, content={'message': 'Se ha eliminado la pelicula',
                                                      'movie': deleted})
    finally:
        db.close()
