"""Publica el siguiente reel de prueba de la planilla. Corre en GitHub Actions.

Drive + planilla (via Apps Script) -> archivo temporal en GitHub -> Meta lo descarga -> reel de prueba.
El video nunca se recodifica. Con MODO=prueba hace todo menos publicar.
"""
import json
import os
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

GRAPH = "https://graph.facebook.com/v24.0"
REPO = os.environ["GITHUB_REPOSITORY"]
GH = os.environ["GH_TOKEN"]
META = os.environ["META_TOKEN"].strip()
PUENTE = os.environ["PUENTE_URL"].strip()
IG = os.environ["IG_ID"].strip()
PRUEBA = os.environ.get("MODO") == "prueba"
TAG = "temporal"


class Fallo(Exception):
    pass


class Dudoso(Exception):
    """Meta no confirmo si publico: no reintentar, para no duplicar."""


def limpiar(x):
    return str(x).replace(META, "***").replace(PUENTE, "***").replace(GH, "***")


def puente(**datos):
    req = urllib.request.Request(PUENTE, data=json.dumps(datos).encode(),
                                 headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=120) as r:
        res = json.load(r)
    if res.get("error"):
        raise Fallo("Planilla: " + res["error"])
    return res


def meta(metodo, ruta, **p):
    p["access_token"] = META
    d = urllib.parse.urlencode(p)
    if metodo == "GET":
        req = urllib.request.Request(f"{GRAPH}/{ruta}?{d}")
    else:
        req = urllib.request.Request(f"{GRAPH}/{ruta}", data=d.encode())
    try:
        with urllib.request.urlopen(req, timeout=90) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        raise Fallo(limpiar(f"Meta HTTP {e.code}: {e.read().decode(errors='replace')[:400]}"))


def bajar(item, destino):
    url = "https://drive.usercontent.google.com/download?" + urllib.parse.urlencode(
        {"id": item["id"], "export": "download", "confirm": "t"})
    for intento in range(4):  # el permiso del link tarda unos segundos en aplicarse
        time.sleep(10 * intento)
        try:
            with urllib.request.urlopen(url, timeout=120) as r, open(destino, "wb") as f:
                while True:
                    b = r.read(1 << 20)
                    if not b:
                        break
                    f.write(b)
            if os.path.getsize(destino) == item["bytes"]:
                return
        except (urllib.error.URLError, OSError):
            pass
    raise Fallo("No se pudo bajar el video de Drive")


def gh(*args, check=True):
    return subprocess.run(["gh", *args], capture_output=True, text=True, check=check).stdout


def borrar_temporal():
    gh("release", "delete", TAG, "--repo", REPO, "--yes", "--cleanup-tag", check=False)


class SinRedirigir(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a):
        return None


def link_directo():
    asset = json.loads(gh("api", f"repos/{REPO}/releases/tags/{TAG}"))["assets"][0]["id"]
    req = urllib.request.Request(
        f"https://api.github.com/repos/{REPO}/releases/assets/{asset}",
        headers={"Authorization": f"Bearer {GH}", "Accept": "application/octet-stream"})
    try:
        urllib.request.build_opener(SinRedirigir).open(req, timeout=60)
    except urllib.error.HTTPError as e:
        if e.headers.get("Location"):
            return e.headers["Location"]
    raise Fallo("GitHub no dio el link del video")


def preparar(caption):
    ultimo = ""
    for intento in range(1, 4):
        cid = meta("POST", f"{IG}/media", media_type="REELS", video_url=link_directo(), caption=caption,
                   trial_params=json.dumps({"graduation_strategy": "MANUAL"}))["id"]
        print(f"Meta procesa el video (intento {intento})", flush=True)
        limite = time.time() + 900
        while time.time() < limite:
            e = meta("GET", cid, fields="status_code,status")
            if e.get("status_code") == "FINISHED":
                return cid
            if e.get("status_code") in ("ERROR", "EXPIRED"):
                ultimo = e.get("status", "")
                break
            time.sleep(10)
        else:
            ultimo = "tardo mas de 15 minutos"
    raise Fallo(f"Meta no pudo procesar el video: {ultimo}")


def publicar(cid):
    try:
        mid = meta("POST", f"{IG}/media_publish", creation_id=cid)["id"]
    except Exception as e:  # noqa: BLE001
        try:
            estado = meta("GET", cid, fields="status_code").get("status_code")
        except Exception:  # noqa: BLE001
            estado = None
        if estado == "FINISHED":
            raise Fallo(limpiar(e))
        raise Dudoso(limpiar(e))
    try:
        return meta("GET", mid, fields="permalink").get("permalink", "")
    except Exception:  # noqa: BLE001
        return f"publicado (id {mid})"


def main():
    item = puente(accion="siguiente", prueba=PRUEBA)
    if item.get("vacia"):
        print("No hay videos listos en la fila.")
        return 0
    print(f"Fila {item['fila']}: {item['nombre']}", flush=True)
    base = {"accion": "resultado", "id": item["id"]}
    try:
        video = "video" + (os.path.splitext(item["nombre"])[1].lower() or ".mp4")
        bajar(item, video)
        borrar_temporal()
        gh("release", "create", TAG, video, "--repo", REPO, "--title", TAG, "--notes", "Se borra solo")
        cid = preparar(item["caption"])
        if PRUEBA:
            puente(**base, estado="prueba")
            print("Prueba OK: todo listo, sin publicar.")
            return 0
        link = publicar(cid)
    except Dudoso as e:
        puente(**base, estado="revisar", detalle=limpiar(e))
        print("Revisar en Instagram si salio:", limpiar(e))
        return 1
    except Exception as e:  # noqa: BLE001
        puente(**base, estado="error", detalle=limpiar(e))
        print("Error:", limpiar(e))
        return 1
    finally:
        borrar_temporal()
    puente(**base, estado="publicado", link=link)
    print("Publicado:", link)
    return 0


if __name__ == "__main__":
    sys.exit(main())
