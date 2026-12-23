"""Diferenças entre o computador e o servidor publicado."""
import os

ON_RAILWAY = "RAILWAY_ENVIRONMENT_NAME" in os.environ  # o Railway define sozinho
PRODUCTION = ON_RAILWAY or os.getenv("ENVIRONMENT") == "production"

# Cabeçalho em que o proxy da hospedagem escreve o endereço de quem acessa. O do Railway apaga o que vier do cliente.
# Só pode ser usado atrás de um proxy que faça isso: fora dele, qualquer um escreveria o endereço que quisesse.
CLIENT_IP_HEADER = os.getenv("CLIENT_IP_HEADER", "x-real-ip" if ON_RAILWAY else "")
