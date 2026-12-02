import os
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, declarative_base


sqliteName = 'movies.sqlite'
base_dir = os.path.dirname(os.path.realpath(__file__))
databaseUrl = os.getenv('DATABASE_URL', f"sqlite:///{os.path.join(base_dir, '..', sqliteName)}")

# check_same_thread=False: uvicorn atiende peticiones en varios hilos y SQLite,
# por defecto, solo permite usar la conexión en el hilo que la creó.
connect_args = {'check_same_thread': False} if databaseUrl.startswith('sqlite') else {}

engine = create_engine(databaseUrl, echo=os.getenv('SQL_ECHO', '1') == '1', connect_args=connect_args)

Session = sessionmaker(bind=engine)

Base = declarative_base()
