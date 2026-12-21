from rest_framework.exceptions import ParseError
from rest_framework.throttling import SimpleRateThrottle


class LoginRateThrottle(SimpleRateThrottle):
    """Cuenta los intentos de inicio de sesión por usuario, no por equipo.

    Todos inician sesión desde el mismo computador, así que contar por
    dirección IP hacía que los errores de una persona bloquearan a todas.
    El usuario se compara como en el inicio de sesión: sin mayúsculas ni
    espacios alrededor. Si la solicitud no trae usuario se cuenta por equipo.
    """

    scope = "login"

    def get_cache_key(self, request, view):
        try:
            username = request.data.get("username")
        except (ParseError, AttributeError):
            username = None
        if isinstance(username, str) and username.strip():
            ident = f"user:{username.strip().lower()}"
        else:
            ident = f"ip:{self.get_ident(request)}"
        return self.cache_format % {"scope": self.scope, "ident": ident}
