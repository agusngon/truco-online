"""
Dibuja los personajes del truco: un retrato SVG por personaje en public/personajes/.
Correr con:  python3 herramientas/personajes.py

Cada retrato se arma con piezas comunes (cabeza, ojos, boca...) más lo propio
de cada personaje (pelo, sombrero, ropa). Todos son personajes inventados.
"""
import base64
import json
import os

T = '#2a1a12'  # tinta de los contornos
AQUI = os.path.dirname(os.path.abspath(__file__))
SALIDA = os.path.join(AQUI, '..', 'public', 'personajes')


def S(w=2.6):
    return f'stroke="{T}" stroke-width="{w}" stroke-linejoin="round" stroke-linecap="round"'


PIEL = {  # (color, sombra)
    'claro': ('#f8d8b9', '#e8b994'),
    'rosado': ('#f6c3a5', '#e2a183'),
    'medio': ('#e2ab80', '#c98f63'),
    'trigueno': ('#c4885b', '#a86d43'),
    'oscuro': ('#8b5737', '#714329'),
}
HOMBROS = 'M10 124 C12 103 31 93 60 93 C89 93 108 103 110 124 Z'


def hombros(color, w=2.6):
    return f'<path d="{HOMBROS}" fill="{color}" {S(w)}/>'


def cuello(p):
    return f'<path d="M50 74 L50 97 Q60 102 70 97 L70 74 Z" fill="{p[1]}" {S()}/>'


def escote(p, forma='v'):
    if forma == 'v':
        return f'<path d="M48 94 L60 108 L72 94 Q60 98 48 94 Z" fill="{p[1]}" {S()}/>'
    return f'<path d="M46 94 Q60 106 74 94 Q60 98 46 94 Z" fill="{p[1]}" {S()}/>'


def cabeza(p, rx=26, ry=30, cy=58, orejas=True):
    out = ''
    if orejas:
        for s in (-1, 1):
            out += f'<ellipse cx="{60 + s * rx}" cy="{cy + 4}" rx="5.2" ry="7.2" fill="{p[0]}" {S()}/>'
    out += f'<ellipse cx="60" cy="{cy}" rx="{rx}" ry="{ry}" fill="{p[0]}" {S()}/>'
    return out


def nube(circulos, color, w=2.6):
    """Varios círculos que forman una sola mancha con borde (pelo con rulos, plumas)."""
    a = ''.join(f'<circle cx="{x}" cy="{y}" r="{r}" fill="{color}" {S(w)}/>' for x, y, r in circulos)
    b = ''.join(f'<circle cx="{x}" cy="{y}" r="{r - w / 2}" fill="{color}"/>' for x, y, r in circulos)
    return a + b


def ojos(tipo='punto', iris=T, y=58, dx=10.5, mira=0):
    out = ''
    for s in (-1, 1):
        x = 60 + s * dx
        if tipo == 'punto':
            out += f'<circle cx="{x + mira}" cy="{y}" r="3.4" fill="{T}"/><circle cx="{x + mira + 1.1}" cy="{y - 1.2}" r="1.1" fill="#fff"/>'
        elif tipo in ('grande', 'pestana'):
            out += f'<ellipse cx="{x}" cy="{y}" rx="5.4" ry="6.2" fill="#fff" {S(2.2)}/>'
            out += f'<circle cx="{x + mira}" cy="{y + .8}" r="3.3" fill="{iris}"/><circle cx="{x + mira}" cy="{y + .8}" r="1.6" fill="{T}"/>'
            out += f'<circle cx="{x + mira + 1.2}" cy="{y - .6}" r="1.1" fill="#fff"/>'
            if tipo == 'pestana':
                out += f'<path d="M{x - 6} {y - 1} Q{x} {y - 9} {x + 6} {y - 1}" fill="none" {S(3.2)}/>'
                out += f'<path d="M{x + s * 5} {y - 4} L{x + s * 8.5} {y - 7.5} M{x + s * 2} {y - 6.5} L{x + s * 4} {y - 10.5}" fill="none" {S(2)}/>'
        elif tipo == 'feliz':
            out += f'<path d="M{x - 5} {y + 1.5} Q{x} {y - 5} {x + 5} {y + 1.5}" fill="none" {S(3)}/>'
        elif tipo == 'cerrados':
            out += f'<path d="M{x - 5} {y} Q{x} {y + 4.5} {x + 5} {y}" fill="none" {S(3)}/>'
        elif tipo == 'bizco':
            out += f'<ellipse cx="{x}" cy="{y}" rx="5.6" ry="6.4" fill="#fff" {S(2.2)}/>'
            out += f'<circle cx="{x - s * 2.6}" cy="{y + .8}" r="2.7" fill="{T}"/><circle cx="{x - s * 2.6 + 1}" cy="{y - .2}" r=".9" fill="#fff"/>'
        elif tipo == 'saltones':
            out += f'<ellipse cx="{x}" cy="{y}" rx="7.6" ry="8.6" fill="#fff" {S(2.4)}/>'
            out += f'<circle cx="{x + s * 1.2}" cy="{y + 1}" r="2.2" fill="{T}"/>'
        elif tipo == 'corazon':
            out += (f'<path d="M{x} {y + 6} C{x - 9} {y} {x - 6} {y - 7} {x} {y - 3} C{x + 6} {y - 7} {x + 9} {y} {x} {y + 6} Z" fill="#e0245e" {S(2)}/>'
                    f'<circle cx="{x - 3}" cy="{y - 2.5}" r="1.3" fill="#fff"/>')
        elif tipo == 'guino':
            if s < 0:
                out += f'<path d="M{x - 5} {y + 1} Q{x} {y - 4} {x + 5} {y + 1}" fill="none" {S(3)}/>'
            else:
                out += f'<ellipse cx="{x}" cy="{y}" rx="5.4" ry="6.2" fill="#fff" {S(2.2)}/><circle cx="{x}" cy="{y + .8}" r="3" fill="{T}"/><circle cx="{x + 1.1}" cy="{y - .4}" r="1" fill="#fff"/>'
        elif tipo == 'ojeras':
            out += f'<circle cx="{x}" cy="{y}" r="3.2" fill="{T}"/><circle cx="{x + 1}" cy="{y - 1.1}" r="1" fill="#fff"/>'
            out += f'<path d="M{x - 6} {y + 4} Q{x} {y + 9} {x + 6} {y + 4} M{x - 4} {y + 7.5} Q{x} {y + 11} {x + 4} {y + 7.5}" fill="none" stroke="#7a4a8a" stroke-width="1.8" stroke-linecap="round"/>'
        elif tipo == 'plata':
            out += f'<ellipse cx="{x}" cy="{y}" rx="6.2" ry="7" fill="#fff" {S(2.2)}/>'
            out += f'<text x="{x}" y="{y + 4.6}" text-anchor="middle" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="12.5" fill="#2f9c4a">$</text>'
        elif tipo == 'canchero':
            out += f'<path d="M{x - 5.5} {y - 1} Q{x} {y + 7} {x + 5.5} {y - 1} Z" fill="#fff" {S(2.2)}/>'
            out += f'<circle cx="{x + mira}" cy="{y + 1.6}" r="2.5" fill="{T}"/>'
            out += f'<path d="M{x - 6.5} {y - 1.2} L{x + 6.5} {y - 1.2}" {S(3.2)}/>'
    return out


def cejas(tipo='normal', color=T, y=48, dx=10.5):
    out = ''
    for s in (-1, 1):
        x = 60 + s * dx
        if tipo == 'normal':
            out += f'<path d="M{x - 5} {y + 1} Q{x} {y - 2} {x + 5} {y + 1}" fill="none" stroke="{color}" stroke-width="3" stroke-linecap="round"/>'
        elif tipo == 'gruesa':
            out += f'<path d="M{x - 6} {y + 1.5} Q{x} {y - 2.5} {x + 6} {y + 1}" fill="none" stroke="{color}" stroke-width="5" stroke-linecap="round"/>'
        elif tipo == 'finas':
            out += f'<path d="M{x - 6} {y + 1} Q{x} {y - 4} {x + 6} {y}" fill="none" stroke="{color}" stroke-width="2.2" stroke-linecap="round"/>'
        elif tipo == 'arriba':
            out += f'<path d="M{x - 5} {y - 1} Q{x} {y - 7} {x + 5} {y - 2}" fill="none" stroke="{color}" stroke-width="3" stroke-linecap="round"/>'
        elif tipo == 'picara':
            dy = -5 if s < 0 else 0
            out += f'<path d="M{x - 5} {y + 1 + dy} Q{x} {y - 3 + dy} {x + 5} {y + 1 + dy}" fill="none" stroke="{color}" stroke-width="3" stroke-linecap="round"/>'
        elif tipo == 'enojada':
            out += f'<path d="M{x + s * 6.5} {y - 3} L{x - s * 5} {y + 2.5}" fill="none" stroke="{color}" stroke-width="4.2" stroke-linecap="round"/>'
        elif tipo == 'pobladas':
            out += f'<ellipse cx="{x + s * 1}" cy="{y}" rx="7" ry="3.6" fill="{color}" {S(2)}/>'
    return out


def nariz(tipo='boton', p=None):
    if tipo == 'boton':
        return f'<path d="M56.5 66 Q60 69.5 63.5 66" fill="none" {S(2.4)}/>'
    if tipo == 'grande':
        return f'<ellipse cx="60" cy="66" rx="6.5" ry="5.5" fill="{p[1]}" {S(2.4)}/>'
    if tipo == 'larga':
        return f'<path d="M60.5 57 Q58 65 55 68 Q59 70.5 63.5 68" fill="none" {S(2.4)}/>'
    return ''


def boca(tipo='sonrisa', y=77, color='#c8283a'):
    if tipo == 'sonrisa':
        return f'<path d="M51 {y - 1} Q60 {y + 7} 69 {y - 1}" fill="none" {S(3)}/>'
    if tipo == 'risa':
        return (f'<path d="M48.5 {y - 3} Q60 {y + 13} 71.5 {y - 3} Z" fill="#7a2318" {S(2.4)}/>'
                f'<path d="M50.5 {y - 2.3} L69.5 {y - 2.3} L68.5 {y + .8} L51.5 {y + .8} Z" fill="#fff"/>'
                f'<ellipse cx="60" cy="{y + 5}" rx="5" ry="2.4" fill="#e0675a"/>')
    if tipo == 'labios':
        return (f'<path d="M50 {y} Q55 {y - 4.5} 60 {y - 2} Q65 {y - 4.5} 70 {y} Q60 {y + 8} 50 {y} Z" fill="{color}" {S(2.2)}/>'
                f'<path d="M51.5 {y} Q60 {y + 2} 68.5 {y}" fill="none" stroke="{T}" stroke-width="1.6" stroke-linecap="round"/>'
                f'<ellipse cx="56" cy="{y + 2.6}" rx="2.2" ry="1" fill="#fff" opacity=".55"/>')
    if tipo == 'mueca':
        return f'<path d="M52 {y} Q62 {y + 3.5} 69.5 {y - 4.5}" fill="none" {S(3)}/>'
    if tipo == 'o':
        return (f'<ellipse cx="60" cy="{y + 2}" rx="6.5" ry="8" fill="#7a2318" {S(2.4)}/>'
                f'<ellipse cx="60" cy="{y + 6.5}" rx="4" ry="2.2" fill="#e0675a"/>')
    if tipo == 'dientes':
        return (f'<path d="M48 {y - 3} Q60 {y + 11} 72 {y - 3} Z" fill="#fff" {S(2.4)}/>'
                f'<path d="M50 {y + 1.6} Q60 {y + 4} 70 {y + 1.6} M56 {y - 2.6} L56 {y + 5} M64 {y - 2.6} L64 {y + 5}" fill="none" stroke="{T}" stroke-width="1.5"/>')
    if tipo == 'lengua':
        return (f'<path d="M50 {y - 2} Q60 {y + 8} 70 {y - 2} Z" fill="#7a2318" {S(2.4)}/>'
                f'<path d="M54 {y + 1} Q53 {y + 15} 60 {y + 15} Q67 {y + 15} 66 {y + 1} Z" fill="#ef6b7d" {S(2.2)}/>'
                f'<path d="M60 {y + 4} L60 {y + 11}" stroke="#b8364a" stroke-width="1.6" stroke-linecap="round"/>')
    if tipo == 'dienton':
        return (f'<path d="M50 {y - 1} Q60 {y + 7} 70 {y - 1}" fill="none" {S(3)}/>'
                f'<path d="M55 {y + 2} L55 {y + 9} L60 {y + 9} L60 {y + 3} M60 {y + 3} L60 {y + 9} L65 {y + 9} L65 {y + 2}" fill="#fff" {S(2)}/>')
    if tipo == 'chueca':
        return (f'<path d="M44 {y - 4} Q48 {y - 9} 52 {y - 2} Q58 {y + 2} 63 {y - 5} Q70 {y - 10} 77 {y - 1} Q66 {y + 16} 44 {y - 4} Z" fill="#fff" {S(2.4)}/>'
                f'<path d="M51 {y - 1} L51 {y + 6} M57 {y} L56 {y + 8} M63 {y - 4} L64 {y + 8} M70 {y - 4} L70 {y + 5}" stroke="{T}" stroke-width="1.6"/>'
                f'<path d="M57.5 {y + .3} L62.6 {y - 3.4} L63.4 {y + 7.5} L56.6 {y + 7.8} Z" fill="{T}"/>'
                f'<path d="M64.6 {y - 4.4} L69.4 {y - 4.2} L69.6 {y + 5.2} L64.8 {y + 7.4} Z" fill="#e9b526"/>')
    if tipo == 'grito':
        return (f'<path d="M47 {y - 4} Q60 {y - 9} 73 {y - 4} Q75 {y + 14} 60 {y + 16} Q45 {y + 14} 47 {y - 4} Z" fill="#7a2318" {S(2.4)}/>'
                f'<path d="M50 {y - 4.5} Q60 {y - 8} 70 {y - 4.5} L69 {y - 1} Q60 {y - 4} 51 {y - 1} Z" fill="#fff"/>'
                f'<ellipse cx="60" cy="{y + 11}" rx="7" ry="3.4" fill="#e0675a"/><ellipse cx="60" cy="{y}" rx="1.6" ry="2.6" fill="#e0675a"/>')
    if tipo == 'bobo':
        return (f'<path d="M52 {y - 1} Q60 {y + 10} 68 {y - 1} Q60 {y + 2} 52 {y - 1} Z" fill="#7a2318" {S(2.4)}/>'
                f'<path d="M59 {y + 3} Q58 {y + 10} 63 {y + 10} Q67 {y + 9} 65 {y + 3} Z" fill="#ef6b7d" {S(1.8)}/>'
                f'<path d="M66 {y + 8} Q67 {y + 14} 66 {y + 17}" fill="none" stroke="#9fd8ff" stroke-width="2.2" stroke-linecap="round"/>')
    if tipo == 'boquita':
        return f'<ellipse cx="60" cy="{y}" rx="3.6" ry="3" fill="{color}" {S(2)}/>'
    return ''


def mejillas(color='#ff7a6a', op=.45, y=69):
    return ''.join(f'<ellipse cx="{60 + s * 15}" cy="{y}" rx="5.5" ry="3.8" fill="{color}" opacity="{op}"/>' for s in (-1, 1))


def aros(color='#e9b526', r=2.6, y=70, dx=26):
    return ''.join(f'<circle cx="{60 + s * dx}" cy="{y}" r="{r}" fill="{color}" {S(1.6)}/>' for s in (-1, 1))


def argollas(color='#e9b526', r=6, y=73, dx=26):
    return ''.join(f'<circle cx="{60 + s * dx}" cy="{y + r - 2}" r="{r}" fill="none" stroke="{T}" stroke-width="5"/>'
                   f'<circle cx="{60 + s * dx}" cy="{y + r - 2}" r="{r}" fill="none" stroke="{color}" stroke-width="2.6"/>' for s in (-1, 1))


def gota(x, y, k=1):
    return f'<path d="M{x} {y} Q{x + 4 * k} {y + 6 * k} {x} {y + 8 * k} Q{x - 4 * k} {y + 6 * k} {x} {y} Z" fill="#9fd8ff" {S(1.6)}/>'


def billete(x, y, giro):
    return (f'<g transform="rotate({giro} {x} {y})"><rect x="{x - 12}" y="{y - 7}" width="24" height="14" rx="1.5" fill="#9ad38f" {S(1.8)}/>'
            f'<rect x="{x - 9}" y="{y - 4.5}" width="18" height="9" rx="1" fill="none" stroke="#3f8f3f" stroke-width="1.2"/>'
            f'<circle cx="{x}" cy="{y}" r="3.4" fill="#cdeec4" stroke="#3f8f3f" stroke-width="1.1"/>'
            f'<text x="{x}" y="{y + 2.4}" text-anchor="middle" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="6.5" fill="#2f7a2f">$</text></g>')


def estrella(x, y, r, color='#ffe27a'):
    q = r * .32
    return f'<path d="M{x} {y - r} L{x + q} {y - q} L{x + r} {y} L{x + q} {y + q} L{x} {y + r} L{x - q} {y + q} L{x - r} {y} L{x - q} {y - q} Z" fill="{color}"/>'


def anteojos(forma, y=58, dx=10.5, marco=T, lente='#fff', op=.25, w=2.6):
    out = ''
    for s in (-1, 1):
        x = 60 + s * dx
        if forma == 'redondos':
            out += f'<circle cx="{x}" cy="{y}" r="8" fill="{lente}" fill-opacity="{op}" stroke="{marco}" stroke-width="{w}"/>'
        elif forma == 'cuadrados':
            out += f'<rect x="{x - 8.5}" y="{y - 6.5}" width="17" height="13" rx="3" fill="{lente}" fill-opacity="{op}" stroke="{marco}" stroke-width="{w}"/>'
        elif forma == 'gato':
            out += (f'<path d="M{x - s * 8} {y - 3} Q{x - s * 8} {y + 7} {x} {y + 7} Q{x + s * 8} {y + 7} {x + s * 9} {y - 1} '
                    f'L{x + s * 12} {y - 8} Q{x} {y - 8} {x - s * 8} {y - 3} Z" fill="{lente}" fill-opacity="{op}" stroke="{marco}" stroke-width="{w}" stroke-linejoin="round"/>')
        elif forma == 'aviador':
            out += (f'<path d="M{x - 8} {y - 5} L{x + 8} {y - 5} Q{x + 9} {y + 8} {x} {y + 8} Q{x - 9} {y + 8} {x - 8} {y - 5} Z" '
                    f'fill="{lente}" fill-opacity="{op}" stroke="{marco}" stroke-width="{w}" stroke-linejoin="round"/>')
        elif forma == 'media':
            out += f'<path d="M{x - 7} {y} L{x + 7} {y} Q{x + 7} {y + 6} {x} {y + 6} Q{x - 7} {y + 6} {x - 7} {y} Z" fill="{lente}" fill-opacity="{op}" stroke="{marco}" stroke-width="{w}"/>'
    ancho = {'redondos': 8, 'cuadrados': 8.5, 'gato': 8, 'aviador': 8, 'media': 7}[forma]
    out += f'<path d="M{60 - dx + ancho} {y - 1} Q60 {y - 4} {60 + dx - ancho} {y - 1}" fill="none" stroke="{marco}" stroke-width="{w}" stroke-linecap="round"/>'
    return out


def rayas_verticales(color, ancho=9, paso=18, x0=4):
    rects = ''.join(f'<rect x="{x}" y="90" width="{ancho}" height="40" fill="{color}"/>' for x in range(x0, 118, paso))
    return f'<g clip-path="url(#torso)">{rects}</g><path d="{HOMBROS}" fill="none" {S()}/>'


TORSO = f'<clipPath id="torso"><path d="{HOMBROS}"/></clipPath>'

# ------------------------------------------------------------------ personajes

P = []


def personaje(id_, nombre, fondo, capas, exclusivo=False, estilo='', destacado=False):
    P.append({'id': id_, 'nombre': nombre, 'fondo': fondo, 'capas': capas, 'exclusivo': exclusivo, 'estilo': estilo, 'destacado': destacado})


# 1. El Parrillero: gordo, barbudo, delantal
p = PIEL['rosado']
personaje('parrillero', 'El Parrillero', '#e07a3c', [
    hombros('#f4f0e6'),
    '<path d="M36 124 L39 99 Q60 106 81 99 L84 124 Z" fill="#7a4a2a" ' + S() + '/>',
    '<path d="M41 100 L47 93 M79 100 L73 93" stroke="#7a4a2a" stroke-width="5" stroke-linecap="round"/>',
    cuello(p),
    cabeza(p, rx=31, ry=30, cy=57),
    '<ellipse cx="52" cy="35" rx="7" ry="3.2" fill="#fff" opacity=".55"/>',
    '<path d="M29.5 52 Q27 42 34 38 Q37 46 35 55 Z" fill="#6b3b1f" ' + S(2.2) + '/>',
    '<path d="M90.5 52 Q93 42 86 38 Q83 46 85 55 Z" fill="#6b3b1f" ' + S(2.2) + '/>',
    '<path d="M29 55 C27 86 40 108 60 110 C80 108 93 86 91 55 C86 72 76 75 60 75 C44 75 34 72 29 55 Z" fill="#6b3b1f" ' + S() + '/>',
    '<path d="M38 84 q3 4 6 0 M76 84 q3 4 6 0 M46 98 q3 4 6 0 M68 98 q3 4 6 0" fill="none" stroke="#4a2612" stroke-width="1.8" stroke-linecap="round"/>',
    mejillas('#ff6b5a', .55, 66),
    ojos('feliz', y=56, dx=12), cejas('gruesa', '#4a2612', y=46, dx=12), nariz('grande', p), gota(88, 36, 1.2), gota(29, 42, .9),
    boca('risa', y=84),
    '<path d="M44 76 C51 69 58 71 60 74 C62 71 69 69 76 76 C69 79 63 78 60 76.5 C57 78 51 79 44 76 Z" fill="#5a3018" ' + S(2.2) + '/>',
])

# 2. La Rubia
p = PIEL['claro']
personaje('rubia', 'La Rubia', '#7ec3e6', [
    '<path d="M25 62 C19 30 38 16 60 16 C83 16 101 30 95 62 C99 84 101 100 98 124 L22 124 C19 100 21 84 25 62 Z" fill="#f2cf5b" ' + S() + '/>',
    hombros('#e2477f'), cuello(p), escote(p, 'u'),
    cabeza(p),
    '<path d="M32 54 C32 30 48 24 63 25 C79 26 89 37 88 53 C80 41 67 36 54 41 C45 44 38 49 32 54 Z" fill="#f2cf5b" ' + S() + '/>',
    '<path d="M54 30 Q66 30 76 37 M40 44 Q46 38 52 36" fill="none" stroke="#c99a2e" stroke-width="2" stroke-linecap="round"/>',
    '<path d="M33 58 C26 80 31 100 24 124 L38 124 C41 102 35 86 37 64 Z" fill="#f2cf5b" ' + S() + '/>',
    '<path d="M87 58 C94 80 89 100 96 124 L82 124 C79 102 85 86 83 64 Z" fill="#f2cf5b" ' + S() + '/>',
    '<circle cx="49" cy="29" r="7" fill="#ff9cc2" ' + S(2.2) + '/><circle cx="71" cy="29" r="7" fill="#ff9cc2" ' + S(2.2) + '/><path d="M56 29 Q60 27 64 29" fill="none" ' + S(2.2) + '/>',
    '<circle cx="47" cy="27" r="2" fill="#fff" opacity=".7"/><circle cx="69" cy="27" r="2" fill="#fff" opacity=".7"/>',
    mejillas('#ff8a9a', .5), ojos('pestana', iris='#3b86d8'), cejas('finas', '#b8862f'), nariz('boton'), boca('labios', color='#e0457b'),
    aros(),
])

# 3. La Diva
p = PIEL['medio']
personaje('diva', 'La Diva', '#8a5bb0', [
    nube([(31, 44, 15), (42, 26, 15), (60, 18, 16), (78, 26, 15), (89, 44, 15), (26, 64, 13), (94, 64, 13), (28, 84, 11), (92, 84, 11)], '#b03a7a'),
    hombros('#cfd2e0'),
    ''.join(f'<circle cx="{x}" cy="{y}" r="1.6" fill="#fff"/>' for x, y in [(30, 110), (40, 104), (50, 114), (70, 114), (80, 104), (90, 110), (60, 118), (24, 118), (96, 118)]),
    cuello(p), escote(p, 'u'),
    cabeza(p),
    '<path d="M36 46 C38 28 52 22 64 24 C78 26 86 36 85 48 C78 36 66 33 58 36 C48 40 40 42 36 46 Z" fill="#b03a7a" ' + S() + '/>',
    '<path d="M48 24 L52 14 L57 22 L60 11 L63 22 L68 14 L72 24 Z" fill="#e9b526" ' + S(2) + '/>',
    '<circle cx="60" cy="18" r="1.8" fill="#e0457b"/>',
    nube([(22, 100, 7), (32, 96, 7), (42, 100, 6), (78, 100, 6), (88, 96, 7), (98, 100, 7), (16, 108, 7), (104, 108, 7)], '#ff8ac4', 2.2),
    ''.join(f'<ellipse cx="{60 + s * 10.5}" cy="53" rx="7.5" ry="4.5" fill="#b06ad8" opacity=".75"/>' for s in (-1, 1)),
    mejillas('#ff6aa0', .45), ojos('guino'), cejas('finas', '#3b1a28', y=46), nariz('boton'), boca('labios', color='#c8102e'),
    '<circle cx="71" cy="71" r="1.5" fill="' + T + '"/>',
    argollas(),
])

# 4. El Tachero
p = PIEL['trigueno']
personaje('tachero', 'El Tachero', '#e9b526', [
    hombros('#8fb7d9'),
    '<path d="M46 94 L52 104 L60 97 L68 104 L74 94 Z" fill="#f4f0e6" ' + S(2.2) + '/>',
    cuello(p), cabeza(p),
    '<path d="M33 50 Q31 58 34 64 L37 63 L37 50 Z M87 50 Q89 58 86 64 L83 63 L83 50 Z" fill="#2b1f17"/>',
    '<path d="M31 45 Q34 21 60 21 Q86 21 89 45 Z" fill="#26221f" ' + S() + '/>',
    '<path d="M32 40 L88 40 L89 45 L31 45 Z" fill="#e9b526"/>',
    ''.join(f'<rect x="{x}" y="40" width="4" height="2.5" fill="{T}"/><rect x="{x + 4}" y="42.5" width="4" height="2.5" fill="{T}"/>' for x in range(32, 88, 8)),
    '<path d="M31 45 L89 45" ' + S() + '/>',
    '<path d="M29 46 Q60 38 99 49 Q90 55 60 50 Q42 49 29 52 Z" fill="#1b1816" ' + S() + '/>',
    ojos('canchero', dx=11), cejas('gruesa', '#1b1410', y=50, dx=11), nariz('larga'),
    ''.join(f'<circle cx="{x}" cy="{y}" r=".9" fill="#5a3a22"/>' for x, y in [(48, 82), (53, 85), (58, 86), (63, 86), (68, 85), (72, 82), (50, 87), (66, 88), (60, 89)]),
    boca('sonrisa', y=78),
    '<path d="M44 73 C50 68 57 70 60 72.5 C63 70 70 68 76 73 C70 77 64 76 60 75 C56 76 50 77 44 73 Z" fill="#1b1410" ' + S(2) + '/>',
    '<path d="M65 80 L81 75" stroke="' + T + '" stroke-width="4.2" stroke-linecap="round"/><path d="M65 80 L81 75" stroke="#e2c08a" stroke-width="2" stroke-linecap="round"/>',
])

# 5. La Abuela
p = PIEL['claro']
personaje('abuela', 'La Abuela', '#9fc98a', [
    nube([(36, 44, 12), (46, 32, 13), (60, 28, 13), (74, 32, 13), (84, 44, 12), (32, 58, 9), (88, 58, 9)], '#d7d5dc'),
    hombros('#b79ad6'),
    '<path d="M46 94 Q53 104 60 98 Q67 104 74 94 Z" fill="#fff" ' + S(2.2) + '/>',
    ''.join(f'<circle cx="60" cy="{y}" r="2.4" fill="#f4e7a8" {S(1.6)}/>' for y in (106, 115)),
    cuello(p), cabeza(p),
    '<path d="M35 48 C38 36 48 33 60 34 C72 33 82 36 85 48 C76 42 68 41 60 42 C52 41 44 42 35 48 Z" fill="#d7d5dc" ' + S(2.2) + '/>',
    ''.join(f'<rect x="{x}" y="{y}" width="15" height="10" rx="5" fill="#f28db2" {S(2.2)}/><path d="M{x + 5} {y + 1} L{x + 5} {y + 9} M{x + 10} {y + 1} L{x + 10} {y + 9}" stroke="#c9577f" stroke-width="1.4"/>'
            for x, y in [(37, 25), (52.5, 20), (68, 25)]),
    mejillas('#ff6b6b', .55), ojos('saltones'), cejas('finas', '#a9a7ae', y=45), nariz('boton'), boca('dienton', y=78),
    anteojos('redondos', marco='#7a4a2a', lente='#cfe8ff', op=.35, w=3.4),
    '<path d="M42 62 Q36 82 50 95 M78 62 Q84 82 70 95" fill="none" stroke="#e9b526" stroke-width="1.6" stroke-dasharray="2 2"/>',
])

# 6. El Abuelo del Truco
p = PIEL['rosado']
personaje('abuelo', 'El Abuelo del Truco', '#2f7a5c', [
    hombros('#f4f0e6'),
    '<path d="M12 124 C14 104 30 95 46 94 L56 124 Z M108 124 C106 104 90 95 74 94 L64 124 Z" fill="#6b4a32" ' + S() + '/>',
    cuello(p), cabeza(p, rx=27),
    '<path d="M32 52 Q28 60 33 66 L36 52 Z M88 52 Q92 60 87 66 L84 52 Z" fill="#eeeeee" ' + S(2) + '/>',
    '<g transform="rotate(18 92 42)"><rect x="85" y="31" width="14" height="21" rx="2" fill="#fdf8ea" ' + S(2) + '/>'
    '<path d="M92 35 L92 47" stroke="#4a76b0" stroke-width="2.4"/><path d="M89 44 L95 44" stroke="#e9b526" stroke-width="2"/></g>',
    '<ellipse cx="58" cy="33" rx="32" ry="12" fill="#3f5a3a" ' + S() + '/>',
    '<path d="M30 36 Q58 44 88 36" fill="none" stroke="#2d4229" stroke-width="2"/>',
    '<path d="M57 21 L59 15 L62 21" fill="#3f5a3a" ' + S(2) + '/>',
    ojos('canchero', dx=11), cejas('pobladas', '#f1f1f1', y=49, dx=11), nariz('grande', p),
    boca('sonrisa', y=80),
    '<path d="M40 76 C46 66 56 68 60 72 C64 68 74 66 80 76 C74 82 66 79 60 76 C54 79 46 82 40 76 Z" fill="#f4f4f4" ' + S(2.2) + '/>',
])

# 7. El Gaucho
p = PIEL['trigueno']
personaje('gaucho', 'El Gaucho', '#c9a56a', [
    hombros('#7a1f1f'),
    f'<g clip-path="url(#torso)"><rect x="0" y="104" width="120" height="5" fill="{T}"/><rect x="0" y="111" width="120" height="3" fill="#f4f0e6"/><rect x="0" y="116" width="120" height="5" fill="{T}"/></g>',
    f'<path d="{HOMBROS}" fill="none" {S()}/>',
    cuello(p),
    '<path d="M47 90 L60 104 L73 90 Q60 96 47 90 Z" fill="#c8283a" ' + S(2.2) + '/>',
    cabeza(p),
    '<path d="M34 46 Q36 34 46 36 L46 46 Z M86 46 Q84 34 74 36 L74 46 Z" fill="#1b1410"/>',
    '<ellipse cx="60" cy="38" rx="46" ry="9" fill="#2b2420" ' + S() + '/>',
    '<path d="M37 38 L40 16 Q60 9 80 16 L83 38 Q60 43 37 38 Z" fill="#2b2420" ' + S() + '/>',
    '<path d="M38.5 31 Q60 36 81.5 31 L82.3 36 Q60 41 37.7 36 Z" fill="#c8283a"/>',
    ojos('punto'), cejas('gruesa', '#1b1410'), nariz('larga'), boca('sonrisa', y=80),
    '<path d="M44 74 C50 70 57 71 60 73 C63 71 70 70 76 74 C76 80 72 82 70 80 C67 77 63 76 60 76 C57 76 53 77 50 80 C48 82 44 80 44 74 Z" fill="#1b1410" ' + S(2) + '/>',
])

# 8. El Tanguero
p = PIEL['claro']
personaje('tanguero', 'El Tanguero', '#8f2f3a', [
    hombros('#1f1c22'),
    '<path d="M48 94 L60 118 L72 94 Q60 99 48 94 Z" fill="#f4f0e6" ' + S(2.2) + '/>',
    '<path d="M57 98 L63 98 L61.5 104 L58.5 104 Z M58.5 104 L61.5 104 L63 118 L57 118 Z" fill="#8f2f3a"/>',
    '<path d="M48 94 L44 104 L54 110 Z M72 94 L76 104 L66 110 Z" fill="#33303a" ' + S(2) + '/>',
    nube([(80, 104, 3.5), (84, 101, 3.5), (84, 107, 3.5), (88, 104, 3.5)], '#e02e3c', 1.8),
    cuello(p), cabeza(p),
    '<path d="M34 50 Q33 42 38 40 L40 52 Z M86 50 Q87 42 82 40 L80 52 Z" fill="#141114" ' + S(2) + '/>',
    '<path d="M27 42 Q60 32 93 42 Q90 48 60 45 Q34 47 27 42 Z" fill="#6f6a72" ' + S() + '/>',
    '<path d="M36 41 L39 20 Q49 15 60 19 Q71 15 81 20 L84 41 Q60 37 36 41 Z" fill="#6f6a72" ' + S() + '/>',
    '<path d="M37.5 33 Q60 30 82.5 33 L83.4 39 Q60 36 36.6 39 Z" fill="#1f1c22"/>',
    '<path d="M50 24 Q60 30 70 24" fill="none" stroke="#565159" stroke-width="2"/>',
    ojos('canchero'), cejas('finas', '#141114', y=49), nariz('larga'), boca('dientes', y=79),
    '<path d="M50 73 Q55 70.5 59 73 M61 73 Q65 70.5 70 73" fill="none" stroke="#141114" stroke-width="2.4" stroke-linecap="round"/>',
    '<path d="M44 80 L80 78" stroke="' + T + '" stroke-width="4.4" stroke-linecap="round"/><path d="M44 80 L80 78" stroke="#3f8f3f" stroke-width="2.2" stroke-linecap="round"/>',
    nube([(40, 78, 4.2), (36, 82, 4.2), (36, 75, 4), (32, 79, 4)], '#e02e3c', 1.8),
])

# 9. El Rockero
p = PIEL['claro']
personaje('rockero', 'El Rockero', '#5b6b8c', [
    '<path d="M28 52 Q26 19 60 19 Q94 19 92 52 L97 124 L80 124 L83 64 L37 64 L40 124 L23 124 Z" fill="#1d1a1a" ' + S() + '/>',
    hombros('#1d1a1a'),
    '<path d="M46 94 L52 124 L68 124 L74 94 Q60 99 46 94 Z" fill="#c8452c" ' + S(2.2) + '/>',
    '<path d="M46 94 L40 112 L52 116 Z M74 94 L80 112 L68 116 Z" fill="#2f2b2b" ' + S(2) + '/>',
    '<circle cx="34" cy="112" r="1.8" fill="#bbb"/><circle cx="86" cy="112" r="1.8" fill="#bbb"/>',
    cuello(p), cabeza(p, orejas=False),
    '<path d="M33 56 Q33 27 60 26 Q87 27 87 56 Q82 38 64 34 L60 42 L56 34 Q38 38 33 56 Z" fill="#1d1a1a" ' + S() + '/>',
    '<path d="M33 54 C30 70 34 84 31 98 L39 98 C40 84 36 72 37 60 Z M87 54 C90 70 86 84 89 98 L81 98 C80 84 84 72 83 60 Z" fill="#1d1a1a" ' + S(2.2) + '/>',
    '<path d="M44 78 Q60 92 76 78 Q72 88 60 90 Q48 88 44 78 Z" fill="#7d6a5e" opacity=".35"/>',
    cejas('normal', '#1d1a1a', y=47),
    anteojos('redondos', lente='#1d1a1a', op=1, w=2.6),
    '<path d="M46 54 L49 51 M68 54 L71 51" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/>',
    nariz('boton'), boca('lengua', y=78),
])

# 10. La Cumbiera
p = PIEL['trigueno']
personaje('cumbiera', 'La Cumbiera', '#3aa39a', [
    '<path d="M70 22 C96 6 114 24 104 50 C98 66 104 80 112 92 C96 88 88 70 90 52 C92 38 86 30 74 30 Z" fill="#3b2216" ' + S() + '/>',
    hombros('#ff5fa2'),
    ''.join(estrella(x, y, 3.2, '#fff6c2') for x, y in [(28, 110), (44, 104), (78, 106), (92, 112), (60, 118)]),
    cuello(p), escote(p, 'u'),
    cabeza(p),
    '<path d="M33 54 C32 30 46 23 60 23 C76 23 88 32 87 54 C82 40 72 34 60 34 C48 34 38 40 33 54 Z" fill="#3b2216" ' + S() + '/>',
    '<path d="M48 27 Q60 24 72 28" fill="none" stroke="#6b4030" stroke-width="2" stroke-linecap="round"/>',
    '<ellipse cx="74" cy="25" rx="7" ry="5" fill="#ff5fa2" ' + S(2.2) + '/>',
    mejillas('#ff5f8f', .45),
    estrella(42, 70, 3.4, '#ffe27a'), estrella(78, 70, 3.4, '#ffe27a'), estrella(47, 76, 2, '#fff'),
    ojos('pestana', iris='#5a3418'), cejas('finas', '#2a160d'), nariz('boton'), boca('labios', color='#e0457b'),
    argollas(r=7.5),
])

# 11. El Futbolero
p = PIEL['medio']
personaje('futbolero', 'El Futbolero', '#4e8b4a', [
    hombros('#f7f7f7'), rayas_verticales('#74b9e6', ancho=10, paso=20, x0=2),
    cuello(p), cabeza(p),
    '<path d="M34 46 L36 30 L42 36 L46 24 L52 32 L58 21 L63 31 L70 23 L74 33 L80 27 L82 38 L86 46 Q60 36 34 46 Z" fill="#20150f" ' + S(2.2) + '/>',
    '<path d="M33 40 Q60 32 87 40 L87 47 Q60 39 33 47 Z" fill="#f7f7f7" ' + S(2.2) + '/>',
    '<path d="M33 42.5 Q60 34.5 87 42.5 L87 45 Q60 37 33 45 Z" fill="#74b9e6"/>',
    ''.join(f'<rect x="{x}" y="64" width="3.5" height="11" rx="1.5" fill="{c}"/>' for x, c in [(40, '#74b9e6'), (44, '#fff'), (48, '#74b9e6'), (69, '#74b9e6'), (73, '#fff'), (77, '#74b9e6')]),
    ojos('grande', y=56), cejas('arriba', '#20150f', y=46), nariz('boton'), boca('grito', y=78),
    '<path d="M46 63 Q44 74 46 84 M74 63 Q76 74 74 84" fill="none" stroke="#9fd8ff" stroke-width="3" stroke-linecap="round"/>',
])

# 12. La Profe
p = PIEL['oscuro']
personaje('profe', 'La Profe', '#f3e3bd', [
    '<path d="M51 7 L72 30" stroke="' + T + '" stroke-width="6" stroke-linecap="round"/>'
    '<path d="M51 7 L72 30" stroke="#f2c230" stroke-width="3.4" stroke-linecap="round"/>'
    '<path d="M49.5 5.5 L53 9" stroke="#f28db2" stroke-width="3.4" stroke-linecap="round"/>',
    f'<circle cx="60" cy="20" r="12" fill="#1b120d" {S()}/>',
    '<path d="M50 16 Q60 12 69 17" fill="none" stroke="#3d2a20" stroke-width="2"/>',
    hombros('#2f8f8a'), cuello(p),
    '<path d="M42 92 Q60 104 78 92 L82 98 Q60 112 38 98 Z" fill="#e9873a" ' + S(2.2) + '/>',
    '<path d="M70 100 L76 118 L82 116 L78 98 Z" fill="#e9873a" ' + S(2.2) + '/>',
    cabeza(p),
    '<path d="M33 54 C32 32 46 26 60 26 C74 26 88 32 87 54 C82 42 72 38 60 38 C48 38 38 42 33 54 Z" fill="#1b120d" ' + S() + '/>',
    mejillas('#c2584a', .35), ojos('punto'), cejas('arriba', '#1b120d', y=46), nariz('boton'), boca('sonrisa'),
    anteojos('cuadrados', marco='#7a1f3a', lente='#fff', op=.2),
    aros('#e9b526', 2.8),
])

# 13. El Chanta
p = PIEL['medio']
personaje('chanta', 'El Chanta', '#c8452c', [
    hombros('#2f9c8f'),
    ''.join(f'<circle cx="{x}" cy="{y}" r="3.4" fill="#ffe27a"/><circle cx="{x}" cy="{y}" r="1.4" fill="#e0457b"/>' for x, y in [(24, 112), (36, 104), (84, 104), (96, 112), (30, 120), (90, 120)]),
    '<path d="M44 94 L60 124 L76 94 Q60 99 44 94 Z" fill="' + p[1] + '" ' + S(2.2) + '/>',
    '<path d="M52 104 q2 -3 4 0 q2 3 4 0 M58 110 q2 -3 4 0 q2 3 4 0" fill="none" stroke="#5a3418" stroke-width="1.5"/>',
    '<path d="M44 94 L36 104 L52 108 Z M76 94 L84 104 L68 108 Z" fill="#f4f0e6" ' + S(2) + '/>',
    '<path d="M49 96 Q60 114 71 96" fill="none" stroke="' + T + '" stroke-width="4.2"/><path d="M49 96 Q60 114 71 96" fill="none" stroke="#e9b526" stroke-width="2.4" stroke-dasharray="3 1.5"/>',
    cuello(p), cabeza(p),
    '<path d="M33 52 C31 30 46 22 62 23 C78 24 89 32 87 52 C82 40 74 35 60 36 C48 36 38 42 33 52 Z" fill="#141114" ' + S() + '/>',
    '<path d="M44 30 Q56 26 66 28 M48 35 Q60 31 72 33" fill="none" stroke="#6b6b80" stroke-width="2" stroke-linecap="round"/>',
    cejas('picara', '#141114', y=46),
    anteojos('aviador', marco='#e9b526', lente='#3b2a1a', op=.85, w=2.2),
    '<path d="M44 53 L47 50" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>',
    nariz('larga'), boca('mueca', y=79),
    '<rect x="62" y="79" width="3.5" height="3.6" rx="1" fill="#e9b526" ' + S(1.2) + '/>',
])

# 14. La Vecina
p = PIEL['claro']
personaje('vecina', 'La Vecina', '#e27a9b', [
    hombros('#8fd0c4'),
    ''.join(f'<circle cx="{x}" cy="{y}" r="2.6" fill="#fff"/><circle cx="{x}" cy="{y}" r="1.1" fill="#e9b526"/>' for x, y in [(24, 112), (38, 104), (50, 116), (70, 116), (82, 104), (96, 112)]),
    cuello(p), cabeza(p),
    '<path d="M36 48 Q40 40 46 44 Q50 38 56 43 L56 48 Z M84 48 Q80 40 74 44 Q70 38 64 43 L64 48 Z" fill="#8a4a2a" ' + S(2) + '/>',
    '<path d="M30 50 C28 24 46 16 60 16 C74 16 92 24 90 50 C84 40 74 36 60 36 C46 36 36 40 30 50 Z" fill="#e04f5f" ' + S() + '/>',
    ''.join(f'<circle cx="{x}" cy="{y}" r="2" fill="#fff"/>' for x, y in [(44, 26), (56, 21), (68, 22), (78, 28), (50, 32), (64, 30), (38, 38), (82, 38)]),
    '<path d="M55 17 Q60 6 66 14 Q60 13 55 17 Z M57 16 Q50 6 46 14 Q52 13 57 16 Z" fill="#e04f5f" ' + S(2) + '/>',
    mejillas('#ff7a8a', .45),
    ojos('grande', mira=2.2), cejas('picara', '#8a4a2a'),
    anteojos('gato', marco='#c8102e', lente='#fff', op=.15, w=2.4),
    nariz('boton'), boca('boquita', y=78, color='#c8283a'),
])

# 15. El Mozo
p = PIEL['claro']
personaje('mozo', 'El Mozo', '#5e8fb0', [
    hombros('#f7f5ee'),
    '<path d="M30 104 L22 124 L40 124 L42 100 Z" fill="#ffffff" ' + S(2.2) + '/><path d="M30 108 L28 120 M35 106 L34 122" stroke="#c9c4b4" stroke-width="1.5"/>',
    cuello(p),
    '<path d="M60 97 L49 91 L49 103 Z M60 97 L71 91 L71 103 Z" fill="#1b1816" ' + S(2) + '/><circle cx="60" cy="97" r="3" fill="#1b1816" ' + S(2) + '/>',
    cabeza(p),
    '<path d="M33 54 C31 30 46 23 60 23 C76 23 89 31 87 54 C84 44 76 37 62 37 L58 30 C52 36 42 40 33 54 Z" fill="#20150f" ' + S() + '/>',
    '<path d="M50 30 Q56 28 60 32 M66 30 Q74 30 80 36" fill="none" stroke="#5a4030" stroke-width="1.8" stroke-linecap="round"/>',
    ojos('bizco'), cejas('arriba', '#20150f'), nariz('boton'), boca('sonrisa', y=80),
    '<path d="M60 74 C55 70 47 71 44 75 C41 78 38 76 39 72 C39 76 43 72 46 71 C52 69 57 71 60 72 C63 71 68 69 74 71 C77 72 81 76 81 72 C82 76 79 78 76 75 C73 71 65 70 60 74 Z" fill="#20150f" ' + S(1.8) + '/>',
])

# 16. La Hippie
p = PIEL['claro']
personaje('hippie', 'La Hippie', '#a7d36a', [
    '<path d="M28 54 Q26 20 60 20 Q94 20 92 54 L95 124 L25 124 Z" fill="#8a5a33" ' + S() + '/>',
    hombros('#e9873a'),
    f'<g clip-path="url(#torso)"><path d="M0 108 L10 102 L20 108 L30 102 L40 108 L50 102 L60 108 L70 102 L80 108 L90 102 L100 108 L110 102 L120 108 L120 114 L0 114 Z" fill="#7a3fa0"/><rect x="0" y="114" width="120" height="4" fill="#ffe27a"/></g>',
    f'<path d="{HOMBROS}" fill="none" {S()}/>',
    cuello(p), cabeza(p),
    '<path d="M33 56 Q33 27 60 26 Q87 27 87 56 Q82 38 62 34 L60 40 L58 34 Q38 38 33 56 Z" fill="#8a5a33" ' + S() + '/>',
    '<path d="M33 54 C29 72 33 88 28 104 L37 104 C39 88 35 72 37 60 Z M87 54 C91 72 87 88 92 104 L83 104 C81 88 85 72 83 60 Z" fill="#8a5a33" ' + S(2.2) + '/>',
    ''.join(nube([(x + 3.2, y, 3), (x - 3.2, y, 3), (x, y + 3.2, 3), (x, y - 3.2, 3)], c, 1.6) + f'<circle cx="{x}" cy="{y}" r="2" fill="#ffe27a"/>'
            for x, y, c in [(38, 37, '#ff6f91'), (49, 30, '#ffffff'), (60, 28, '#5bc0eb'), (71, 30, '#ff6f91'), (82, 37, '#ffffff')]),
    mejillas('#ff8a6a', .45), ojos('corazon'), cejas('arriba', '#5a3418', y=45),
    nariz('boton'), boca('sonrisa'),
    '<path d="M34 70 L34 78 M86 70 L86 78" stroke="' + T + '" stroke-width="1.4"/><path d="M34 78 q-3 6 0 10 q3 -4 0 -10 M86 78 q-3 6 0 10 q3 -4 0 -10" fill="#5bc0eb" ' + S(1.4) + '/>',
])

# 17. El Cheto
p = PIEL['rosado']
personaje('cheto', 'El Cheto', '#2f4f7f', [
    hombros('#bfe0f2'),
    '<path d="M46 94 L52 102 L60 97 L68 102 L74 94 Z" fill="#ffffff" ' + S(2.2) + '/>',
    '<path d="M14 108 C26 96 46 100 60 108 C74 100 94 96 106 108 L102 116 C90 106 74 108 64 116 L56 116 C46 108 30 106 18 116 Z" fill="#f4a3b6" ' + S(2.2) + '/>',
    '<circle cx="60" cy="113" r="5" fill="#f4a3b6" ' + S(2.2) + '/>',
    cuello(p), cabeza(p),
    '<path d="M33 52 C31 30 46 21 64 22 C84 23 96 30 92 40 C86 36 78 36 74 40 C64 36 50 40 33 52 Z" fill="#9a6a3a" ' + S() + '/>',
    '<path d="M60 26 Q76 24 88 31" fill="none" stroke="#c89a5f" stroke-width="2" stroke-linecap="round"/>',
    mejillas('#ff7a6a', .5), ojos('cerrados'), cejas('arriba', '#7a5028', y=47), nariz('boton'), boca('mueca', y=78),
])

# 18. La Señora Paqueta
p = PIEL['claro']
personaje('paqueta', 'La Señora Paqueta', '#5b8fc7', [
    '<path d="M30 58 C26 34 42 26 60 26 C78 26 94 34 90 58 C92 70 88 80 82 84 L38 84 C32 80 28 70 30 58 Z" fill="#a8432a" ' + S() + '/>',
    hombros('#3b2a4a'),
    nube([(20, 102, 7), (30, 97, 7), (40, 99, 6), (80, 99, 6), (90, 97, 7), (100, 102, 7), (14, 110, 7), (106, 110, 7)], '#f3e6cf', 2.2),
    cuello(p),
    ''.join(f'<circle cx="{60 + 12 * c}" cy="{86 + 7 * (1 - c * c) ** .5 * 1.3}" r="2.4" fill="#ffffff" {S(1.4)}/>' for c in (-1, -.75, -.5, -.25, 0, .25, .5, .75, 1)),
    cabeza(p),
    '<path d="M34 54 C34 38 46 34 60 34 C74 34 86 38 86 54 C80 46 70 44 60 46 C50 44 40 46 34 54 Z" fill="#a8432a" ' + S(2.2) + '/>',
    '<g transform="rotate(-10 60 32)"><ellipse cx="60" cy="34" rx="44" ry="9" fill="#7a1f3a" ' + S() + '/>'
    '<path d="M40 33 Q42 16 60 15 Q78 16 80 33 Q60 37 40 33 Z" fill="#7a1f3a" ' + S() + '/>'
    '<path d="M41 28 Q60 32 79 28 L79.6 32 Q60 36 40.4 32 Z" fill="#e9b526"/></g>',
    nube([(84, 24, 4), (89, 21, 4), (89, 27, 4), (93, 24, 4)], '#f4a3b6', 1.8),
    ojos('pestana', iris='#4a6b3a'), cejas('finas', '#6b2a18'), nariz('boton'), boca('labios', color='#b5122b'),
    aros('#ffffff', 3),
])

# 19. El Murguero
p = PIEL['medio']
personaje('murguero', 'El Murguero', '#2b2440', [
    '<path d="M30 40 L26 72 L33 72 Z" fill="#e9b526" ' + S(2) + '/><path d="M90 40 L94 76 L87 76 Z" fill="#5bc0eb" ' + S(2) + '/>',
    '<path d="M27 46 L22 84 L28 84 Z" fill="#e0457b" ' + S(2) + '/>',
    hombros('#5a2d82'),
    '<path d="M46 94 L56 124 L64 124 L74 94 Q60 99 46 94 Z" fill="#f4f0e6" ' + S(2.2) + '/>',
    '<path d="M46 94 L40 106 L56 124 M74 94 L80 106 L64 124" fill="none" stroke="#e9b526" stroke-width="3" stroke-dasharray="3 2"/>',
    cuello(p), cabeza(p),
    '<ellipse cx="60" cy="60" rx="24" ry="27" fill="#ffffff" opacity=".92"/>',
    '<path d="M49.5 44 L55 58 L49.5 72 L44 58 Z" fill="#5bc0eb" ' + S(1.8) + '/><path d="M70.5 44 L76 58 L70.5 72 L65 58 Z" fill="#e0457b" ' + S(1.8) + '/>',
    estrella(40, 74, 4.4, '#e9b526'), estrella(80, 74, 4.4, '#e9b526'),
    '<ellipse cx="60" cy="37" rx="32" ry="7" fill="#3a1d55" ' + S() + '/>',
    '<path d="M38 37 L40 4 L80 4 L82 37 Q60 41 38 37 Z" fill="#5a2d82" ' + S() + '/>',
    ''.join(f'<circle cx="{x}" cy="{y}" r="1.7" fill="{c}"/>' for x, y, c in
            [(46, 10, '#e9b526'), (54, 14, '#5bc0eb'), (62, 9, '#e0457b'), (70, 15, '#e9b526'), (76, 9, '#fff'), (48, 22, '#fff'), (58, 25, '#e9b526'), (68, 22, '#5bc0eb'), (75, 28, '#e0457b'), (44, 30, '#5bc0eb')]),
    '<path d="M39.5 30 Q60 34 80.5 30" fill="none" stroke="#e9b526" stroke-width="3"/>',
    ojos('grande', iris='#3a1d55'), cejas('arriba', T, y=44), nariz('boton'), boca('dientes', y=78),
])

# 20. El Kiosquero
p = PIEL['medio']
personaje('kiosquero', 'El Kiosquero', '#f0b37e', [
    hombros('#8a5a33'),
    '<path d="M46 94 L60 112 L74 94 Q60 99 46 94 Z" fill="#f4f0e6" ' + S(2.2) + '/>',
    ''.join(f'<circle cx="{x}" cy="{y}" r="2" fill="#e9d6a8" {S(1.2)}/>' for x, y in [(56, 116), (64, 116)]),
    cuello(p), cabeza(p, rx=27),
    '<ellipse cx="52" cy="35" rx="7" ry="3" fill="#fff" opacity=".5"/>',
    nube([(33, 48, 5), (31, 56, 5), (35, 42, 4)], '#c9c7cc', 2),
    nube([(87, 48, 5), (89, 56, 5), (85, 42, 4)], '#c9c7cc', 2),
    '<path d="M86 30 L98 52" stroke="' + T + '" stroke-width="6" stroke-linecap="round"/><path d="M86 30 L98 52" stroke="#f2c230" stroke-width="3.4" stroke-linecap="round"/>',
    ojos('punto', y=56, dx=10.5), cejas('pobladas', '#c9c7cc', y=47),
    nariz('grande', p),
    anteojos('media', y=64, dx=11, marco=T, lente='#cfe8ff', op=.35, w=2.2),
    boca('boquita', y=80, color='#7a2318'), mejillas('#ff7a6a', .4, 72),
    '<path d="M62 80 L80 90" stroke="' + T + '" stroke-width="3.6" stroke-linecap="round"/><path d="M62 80 L80 90" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/>',
    '<circle cx="84" cy="93" r="7" fill="#ff5fa2" ' + S(2.2) + '/><path d="M84 93 m-4 0 a4 4 0 1 1 4 4 a2.5 2.5 0 1 1 -2.5 -2.5" fill="none" stroke="#fff" stroke-width="1.6"/>',
])

# 21. La Folklorista
p = PIEL['trigueno']
personaje('folklorista', 'La Folklorista', '#3f7f8f', [
    hombros('#f7f5ee'),
    ''.join(f'<circle cx="{x}" cy="{y}" r="2.2" fill="{c}"/>' for x, y, c in [(42, 100, '#c8283a'), (50, 103, '#e9b526'), (70, 103, '#e9b526'), (78, 100, '#c8283a'), (60, 104, '#4e8b4a')]),
    cuello(p), escote(p, 'u'),
    cabeza(p),
    '<path d="M33 56 Q33 27 60 26 Q87 27 87 56 Q82 38 62 34 L60 40 L58 34 Q38 38 33 56 Z" fill="#1b120d" ' + S() + '/>',
    ''.join(f'<ellipse cx="{x}" cy="{y}" rx="5" ry="5.5" fill="#1b120d" {S(2)}/>' for x, y in [(34, 66), (33, 76), (32, 86), (31, 96), (86, 66), (87, 76), (88, 86), (89, 96)]),
    '<path d="M27 102 L31 104 L35 102 L33 108 L29 108 Z M85 102 L89 104 L93 102 L91 108 L87 108 Z" fill="#c8283a" ' + S(1.8) + '/>',
    nube([(36, 34, 4.2), (42, 31, 4.2), (40, 38, 4.2), (33, 39, 4)], '#e02e3c', 1.8), '<circle cx="38" cy="35.5" r="2" fill="#ffe27a"/>',
    mejillas('#e05a4a', .4), ojos('pestana', iris='#4a2a14'), cejas('finas', '#1b120d'), nariz('boton'), boca('sonrisa'),
])

# 22. El Programador
p = PIEL['oscuro']
personaje('programador', 'El Programador', '#4a4f9c', [
    hombros('#8a8f99'),
    '<path d="M36 96 Q60 112 84 96 L84 104 Q60 120 36 104 Z" fill="#7a7f89" ' + S(2.2) + '/>',
    '<path d="M54 104 L53 118 M66 104 L67 118" stroke="#f4f0e6" stroke-width="2.4" stroke-linecap="round"/>',
    cuello(p), cabeza(p),
    nube([(36, 40, 9), (44, 30, 9), (54, 25, 9), (66, 25, 9), (76, 30, 9), (84, 40, 9), (32, 50, 7), (88, 50, 7)], '#1a120e'),
    '<path d="M30 58 Q28 18 60 16 Q92 18 90 58" fill="none" stroke="' + T + '" stroke-width="8" stroke-linecap="round"/>'
    '<path d="M30 58 Q28 18 60 16 Q92 18 90 58" fill="none" stroke="#e0457b" stroke-width="4.4" stroke-linecap="round"/>',
    '<rect x="23" y="52" width="11" height="18" rx="5" fill="#e0457b" ' + S() + '/><rect x="86" y="52" width="11" height="18" rx="5" fill="#e0457b" ' + S() + '/>',
    ojos('ojeras'), cejas('normal', '#1a120e'), nariz('boton'), boca('mueca', y=79),
    anteojos('cuadrados', marco=T, lente='#bfe6ff', op=.25),
    gota(85, 40, 1.1),
])

# 23. La Psicóloga
p = PIEL['claro']
personaje('psicologa', 'La Psicóloga', '#c2b6e0', [
    '<path d="M30 56 C28 32 42 24 60 24 C78 24 92 32 90 56 L92 82 L28 82 Z" fill="#d9572b" ' + S() + '/>',
    hombros('#e9b526'),
    '<path d="M46 90 Q60 98 74 90 L74 98 Q60 106 46 98 Z" fill="#d8a41f" ' + S(2.2) + '/>',
    cuello(p), cabeza(p),
    '<path d="M33 50 C33 30 46 26 60 26 C74 26 87 30 87 50 L80 46 L74 50 L68 46 L62 50 L56 46 L50 50 L44 46 L38 50 Z" fill="#d9572b" ' + S() + '/>',
    mejillas('#ff8a7a', .4), ojos('punto'), cejas('picara', '#a8401f', y=47),
    anteojos('redondos', marco=T, lente='#fff', op=.15, w=3.2),
    nariz('boton'), boca('sonrisa', y=78),
    aros('#3aa39a', 3),
])

# 24. El Pelado
p = PIEL['trigueno']
personaje('pelado', 'El Pelado', '#7a9e3a', [
    hombros(p[0]),
    '<path d="M38 124 L42 102 Q50 96 50 94 L70 94 Q70 96 78 102 L82 124 Z" fill="#3b6fd8" ' + S() + '/>',
    '<path d="M42 102 L36 93 M78 102 L84 93" stroke="#3b6fd8" stroke-width="5" stroke-linecap="round"/>',
    cuello(p),
    ''.join(f'<ellipse cx="{60 + s * 27}" cy="62" rx="8" ry="10" fill="{p[0]}" {S()}/>' for s in (-1, 1)),
    '<circle cx="87" cy="73" r="3" fill="none" stroke="#e9b526" stroke-width="2.4"/>',
    cabeza(p, rx=26, ry=31, cy=57, orejas=False),
    '<ellipse cx="50" cy="35" rx="9" ry="4" fill="#fff" opacity=".5" transform="rotate(-20 50 35)"/>',
    '<path d="M64 30 L68 30 M66 28 L66 32" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/>',
    mejillas('#e0574a', .45), ojos('guino'), cejas('gruesa', '#2a160d', y=47), nariz('grande', p), boca('dienton', y=79),
])


# ------------------------------------------------------------------ la barra (van primeros)
PRIMEROS = len(P)

# El Tanardo: hincha de Boca a los gritos
p = PIEL['claro']
personaje('tanardo', 'El Tanardo', '#f2c230', [
    hombros('#0b3c8c'),
    f'<g clip-path="url(#torso)"><rect x="0" y="105" width="120" height="9" fill="#f2c230"/></g><path d="{HOMBROS}" fill="none" {S()}/>',
    cuello(p),
    '<path d="M38 90 Q60 101 82 90 L84 98 Q60 110 36 98 Z" fill="#0b3c8c" ' + S(2.2) + '/>',
    '<path d="M44 94 L44 101 M52 96 L52 103 M68 96 L68 103 M76 94 L76 101" stroke="#f2c230" stroke-width="3"/>',
    '<path d="M70 99 L66 124 L78 124 L80 100 Z" fill="#0b3c8c" ' + S(2.2) + '/><path d="M68 108 L79 108 M67 116 L78.5 116" stroke="#f2c230" stroke-width="3.4"/>',
    cabeza(p),
    '<path d="M33 52 L28 36 L38 40 L37 24 L46 33 L50 18 L57 29 L63 16 L67 29 L75 20 L77 33 L86 26 L85 40 L93 37 L87 53 Q74 40 60 40 Q46 40 33 52 Z" fill="#16110e" ' + S() + '/>',
    '<path d="M67 44 L71 48 L75 44 M71 48 L71 52" fill="none" stroke="#d0453a" stroke-width="2.2" stroke-linecap="round"/>',
    mejillas('#ff4a3a', .6, 70), ojos('saltones', y=59), cejas('enojada', '#16110e', y=49), nariz('boton'), boca('grito', y=80),
    gota(88, 46, 1.1), gota(30, 52, .9),
])

# El Pinocho: quemado por el sol, sonrisa rara y lleno de plata
p = ('#f2876a', '#d86a4f')
personaje('pinocho', 'El Pinocho', '#2f7a3a', [
    billete(16, 30, -24), billete(100, 22, 22), billete(10, 70, 14), billete(106, 64, -16), billete(24, 8, 8), billete(84, 4, -12), billete(6, 100, -8), billete(112, 96, 18),
    ''.join(f'<circle cx="{x}" cy="{y}" r="4.6" fill="#f2c230" {S(1.6)}/><text x="{x}" y="{y + 2.4}" text-anchor="middle" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="6.5" fill="#9a6a0a">$</text>'
            for x, y in [(30, 18), (92, 40), (26, 92), (96, 84)]),
    hombros('#9fd3f0'),
    ''.join(f'<path d="M{x} {y} l6 -3 l-2 6 z" fill="#ffe27a" stroke="#c89a1f" stroke-width="1"/>' for x, y in [(26, 112), (40, 104), (78, 106), (92, 114)]),
    cuello(p), escote(p, 'v'),
    cabeza(p),
    '<path d="M34 48 C34 30 46 25 60 25 C74 25 86 30 86 48 C80 38 72 35 60 36 C50 36 40 40 34 48 Z" fill="#c9a26a" ' + S() + '/>',
    '<rect x="42" y="27" width="15" height="8" rx="3.5" fill="#1d1a1a" ' + S(2) + '/><rect x="63" y="27" width="15" height="8" rx="3.5" fill="#1d1a1a" ' + S(2) + '/><path d="M57 30 L63 30" ' + S(2) + '/>',
    '<path d="M40 52 Q49 46 57 52 L63 52 Q71 46 80 52 Q80 66 70 66 Q63 66 60 59 Q57 66 50 66 Q40 66 40 52 Z" fill="#fbe0c8"/>',
    nariz('grande', ('#e0574a', '#e0574a')),
    '<path d="M57 63 l2 -2 l1.5 2 M62 66 l2 -1.5 l1 2" fill="none" stroke="#fff" stroke-width="1.3" stroke-linecap="round"/>',
    mejillas('#e0362a', .55, 70), ojos('plata'), cejas('arriba', '#9a7040', y=46), boca('chueca', y=80),
])

# El Tima: todo tatuado, bien fachero
p = PIEL['medio']
TINTA = '#2d3a5a'
personaje('tima', 'El Tima', '#22202b', [
    hombros(p[0]),
    '<path d="M38 124 L42 102 Q50 96 50 94 L70 94 Q70 96 78 102 L82 124 Z" fill="#16141a" ' + S() + '/>',
    f'<path d="M16 116 Q22 104 32 106 Q26 112 30 120 M20 122 Q26 114 34 116" fill="none" stroke="{TINTA}" stroke-width="2.2" stroke-linecap="round"/>',
    f'<path d="M86 106 Q96 100 104 110 Q96 108 92 116 Q90 110 86 106 Z" fill="none" stroke="{TINTA}" stroke-width="2.2"/>',
    estrella(98, 120, 5, TINTA),
    cuello(p),
    f'<path d="M53 80 Q60 76 67 80" fill="none" stroke="{TINTA}" stroke-width="1.8"/>',
    f'<text x="60" y="91" text-anchor="middle" font-family="Georgia, serif" font-style="italic" font-weight="700" font-size="7.5" fill="{TINTA}">Leal</text>',
    '<path d="M50 96 Q60 106 70 96" fill="none" stroke="' + T + '" stroke-width="4.2"/><path d="M50 96 Q60 106 70 96" fill="none" stroke="#e9b526" stroke-width="2.4" stroke-dasharray="3 1.5"/>',
    cabeza(p),
    '<path d="M34 48 Q33 28 60 27 Q87 28 86 48 Q78 40 60 39 Q42 40 34 48 Z" fill="#1b1410" ' + S() + '/>',
    '<path d="M35 52 Q34 46 37 44 L39 54 Z M85 52 Q86 46 83 44 L81 54 Z" fill="#1b1410" opacity=".5"/>',
    '<path d="M40 41 L46 37 M42 44 L48 40" stroke="' + p[0] + '" stroke-width="1.6"/>',
    ojos('canchero'), cejas('normal', '#1b1410'),
    f'<rect x="45" y="45" width="2.4" height="6" fill="{p[0]}" transform="rotate(20 46 48)"/>',
    estrella(46, 69, 3.6, TINTA), f'<path d="M77 64 l0 7 M73.5 67.5 l7 0" stroke="{TINTA}" stroke-width="1.8"/>',
    f'<circle cx="80" cy="76" r="1" fill="{TINTA}"/><circle cx="83" cy="73" r="1" fill="{TINTA}"/><circle cx="83" cy="79" r="1" fill="{TINTA}"/>',
    nariz('larga'), boca('mueca', y=80),
    '<circle cx="34" cy="70" r="2.2" fill="#e8e8f0" ' + S(1.2) + '/>',
])

# El Filo: crossfitero, cuello de toro y cara de nada
p = PIEL['rosado']
personaje('filo', 'El Filo', '#ff7a3d', [
    f'<path d="M-6 124 C-6 92 24 80 60 82 C96 80 126 92 126 124 Z" fill="{p[0]}" {S()}/>',
    '<path d="M14 104 Q22 92 34 92 M106 104 Q98 92 86 92 M20 120 Q26 108 36 106 M100 120 Q94 108 84 106" fill="none" stroke="' + p[1] + '" stroke-width="2.6" stroke-linecap="round"/>',
    '<path d="M40 124 L43 96 Q60 104 77 96 L80 124 Z" fill="#3b6fd8" ' + S() + '/>',
    '<path d="M43 97 L37 84 M77 97 L83 84" stroke="#3b6fd8" stroke-width="4" stroke-linecap="round"/>',
    f'<path d="M44 66 L38 92 Q60 100 82 92 L76 66 Z" fill="{p[1]}" {S()}/>',
    '<path d="M46 80 Q52 86 50 94 M74 80 Q68 86 70 94" fill="none" stroke="#c98a6a" stroke-width="2" stroke-linecap="round"/>',
    cabeza(p, rx=20, ry=24, cy=52),
    '<path d="M41 42 Q42 28 60 27 Q78 28 79 42 Q60 36 41 42 Z" fill="#7a4a2a" ' + S(2.2) + '/>',
    '<path d="M40 40 Q60 33 80 40 L80 46 Q60 39 40 46 Z" fill="#ff3b6a" ' + S(2) + '/>',
    ojos('bizco', y=54, dx=8), cejas('arriba', '#7a4a2a', y=47, dx=8),
    '<path d="M57 60 Q60 63 63 60" fill="none" ' + S(2) + '/>',
    boca('bobo', y=67), gota(78, 50, .9), gota(40, 56, .8),
])

# El Muso: rubio platinado, chicle y cara de travieso
p = PIEL['claro']
personaje('muso', 'El Muso', '#2fb5a0', [
    hombros('#ff9f1c'),
    '<path d="M38 96 Q60 112 82 96 L82 104 Q60 120 38 104 Z" fill="#e8860c" ' + S(2.2) + '/>',
    '<path d="M54 104 L53 118 M66 104 L67 118" stroke="#f4f0e6" stroke-width="2.4" stroke-linecap="round"/>',
    cuello(p), cabeza(p),
    '<path d="M32 52 L26 40 L35 40 L30 26 L42 32 L42 16 L52 26 L58 12 L64 25 L72 14 L75 28 L86 20 L84 34 L95 34 L88 52 Q78 40 64 42 Q60 34 54 42 Q42 40 32 52 Z" fill="#ffe066" ' + S() + '/>',
    '<path d="M44 30 L48 38 M60 22 L61 32 M74 28 L72 37" stroke="#e8b923" stroke-width="2" stroke-linecap="round"/>',
    ''.join(f'<circle cx="{x}" cy="{y}" r="1.1" fill="#c9773f"/>' for x, y in [(44, 66), (48, 68), (45, 71), (72, 66), (76, 68), (75, 71), (57, 62), (63, 62)]),
    ojos('guino'), cejas('arriba', '#d9a21f', y=46), nariz('boton'), boca('boquita', y=79, color='#c8283a'),
    '<circle cx="62" cy="85" r="10" fill="#ff8fc6" ' + S(2.2) + '/><ellipse cx="58" cy="81" rx="3" ry="2" fill="#fff" opacity=".8"/>',
])

# Feche: medio vagabundo, rechonchón, pero con facha
p = PIEL['medio']
personaje('feche', 'Feche', '#b07a4a', [
    hombros('#6b5a3a'),
    '<rect x="24" y="106" width="13" height="11" fill="#a8432a" ' + S(1.8) + '/><path d="M26 108 L35 108 M26 115 L35 115" stroke="#f4f0e6" stroke-width="1.2" stroke-dasharray="2 1.5"/>',
    '<rect x="84" y="104" width="12" height="12" fill="#3f7f8f" transform="rotate(10 90 110)" ' + S(1.8) + '/>',
    cuello(p),
    '<path d="M36 90 Q60 104 84 90 L86 98 Q60 112 34 98 Z" fill="#c8452c" ' + S(2.2) + '/>',
    '<path d="M42 98 L36 124 L48 124 L50 100 Z" fill="#c8452c" ' + S(2.2) + '/>',
    nube([(78, 108, 3.2), (82, 105, 3.2), (82, 111, 3.2), (86, 108, 3.2)], '#ffe27a', 1.6),
    cabeza(p, rx=31, ry=28, cy=60),
    '<path d="M42 80 Q60 92 78 80" fill="none" stroke="' + p[1] + '" stroke-width="2.4" stroke-linecap="round"/>',
    '<path d="M36 72 Q40 90 60 90 Q80 90 84 72 Q78 80 60 80 Q42 80 36 72 Z" fill="#3b2a1e" opacity=".35"/>',
    '<g transform="rotate(-8 60 34)"><path d="M30 46 Q30 18 60 17 Q90 18 90 46 Z" fill="#c8452c" ' + S() + '/>'
    '<rect x="28" y="40" width="64" height="10" rx="4" fill="#a8432a" ' + S() + '/>'
    '<path d="M42 22 L42 40 M51 19 L51 40 M60 18 L60 40 M69 19 L69 40 M78 22 L78 40" stroke="#a8432a" stroke-width="1.8"/></g>',
    nube([(56, 12, 5), (61, 9, 5), (64, 14, 5)], '#f4f0e6', 2),
    anteojos('cuadrados', y=59, dx=12, lente='#1d1a1a', op=.9, w=2.6),
    '<path d="M44 56 L47 53 M68 56 L71 53" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>',
    cejas('picara', '#2a1a12', y=50, dx=12),
    mejillas('#e0574a', .5, 72), nariz('grande', p), boca('mueca', y=80),
    '<path d="M66 79 L86 70" stroke="' + T + '" stroke-width="3.6" stroke-linecap="round"/><path d="M66 79 L86 70" stroke="#e9d27a" stroke-width="1.8" stroke-linecap="round"/>',
    '<path d="M86 70 l3 -4 M86 70 l4 -1 M86 70 l1 -4.5" stroke="#d9b94a" stroke-width="1.6" stroke-linecap="round"/>',
])

# El Mago Titi: mago que juega a la pelota
p = PIEL['trigueno']
personaje('magotiti', 'El Mago Titi', '#2b2160', [
    ''.join(estrella(x, y, r, '#ffe27a') for x, y, r in [(16, 24, 3), (102, 30, 2.6), (12, 60, 2.2), (106, 56, 3), (24, 44, 1.8)]),
    hombros('#7a3fa0'),
    ''.join(estrella(x, y, 3, '#ffe27a') for x, y in [(24, 112), (32, 104), (88, 104)]),
    '<text x="60" y="121" text-anchor="middle" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="15" fill="#ffe27a" stroke="' + T + '" stroke-width="1">10</text>',
    cuello(p), cabeza(p),
    '<path d="M36 64 Q34 96 60 112 Q86 96 84 64 Q78 78 60 78 Q42 78 36 64 Z" fill="#f2f2f2" ' + S() + '/>',
    '<path d="M48 86 Q52 96 56 100 M64 100 Q68 96 72 86 M60 84 L60 104" fill="none" stroke="#c9c9d2" stroke-width="1.6" stroke-linecap="round"/>',
    '<path d="M48 73 C53 69 58 70 60 72 C62 70 67 69 72 73 C66 76 62 75 60 74 C58 75 54 76 48 73 Z" fill="#f2f2f2" ' + S(2) + '/>',
    '<path d="M54 79 Q60 85 66 79 Z" fill="#7a2318" ' + S(2) + '/>',
    '<path d="M22 44 Q60 32 98 44 Q92 52 60 48 Q28 52 22 44 Z" fill="#3b4fd8" ' + S() + '/>',
    '<path d="M36 44 Q44 22 58 10 Q70 0 86 4 Q74 10 76 22 Q80 34 84 44 Q60 38 36 44 Z" fill="#3b4fd8" ' + S() + '/>',
    estrella(56, 30, 4.2), estrella(70, 22, 3.2), estrella(48, 40, 2.6),
    '<path d="M74 34 A5 5 0 1 0 79 40 A4 4 0 1 1 74 34 Z" fill="#ffe27a"/>',
    ojos('grande', iris='#7a3fa0', y=58), cejas('arriba', '#f2f2f2', y=48),
    nariz('larga'),
    f'<circle cx="98" cy="100" r="13" fill="#fff" {S()}/>',
    f'<path d="M98 93 L104 97 L102 104 L94 104 L92 97 Z" fill="{T}"/>',
    f'<path d="M98 93 L98 87.5 M104 97 L110 95 M102 104 L106 110 M94 104 L90 110 M92 97 L86 95" stroke="{T}" stroke-width="1.8"/>',
    '<path d="M80 86 q-4 -2 -6 2 M84 116 q-6 2 -6 -2" fill="none" stroke="#ffe27a" stroke-width="2" stroke-linecap="round"/>',
    estrella(82, 92, 3), estrella(110, 84, 2.6),
])

# El Perno: un tornillo con cara
personaje('perno', 'El Perno', '#5bc0eb', [
    '<path d="M46 84 L74 84 L74 124 L46 124 Z" fill="#b8bec7" ' + S() + '/>',
    '<rect x="64" y="84" width="9" height="40" fill="#9aa1ab"/>',
    ''.join(f'<path d="M46 {y} L74 {y - 5}" stroke="{T}" stroke-width="2"/>' for y in range(92, 126, 6)),
    '<path d="M46 84 L46 124 M74 84 L74 124" ' + S() + '/>',
    '<circle cx="52" cy="112" r="2.4" fill="#c96a2a" opacity=".8"/><circle cx="68" cy="100" r="1.8" fill="#c96a2a" opacity=".8"/>',
    '<ellipse cx="60" cy="84" rx="38" ry="8" fill="#9aa1ab" ' + S() + '/>',
    '<path d="M22 78 Q22 22 60 22 Q98 22 98 78 Q98 86 60 86 Q22 86 22 78 Z" fill="#cfd4dc" ' + S() + '/>',
    '<path d="M30 74 Q30 34 56 28" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".7"/>',
    '<path d="M86 50 Q90 64 86 76" fill="none" stroke="#9aa1ab" stroke-width="4" stroke-linecap="round"/>',
    '<path d="M52 28 L68 28 L68 34 L74 34 L74 40 L68 40 L68 40 L52 40 L52 40 L46 40 L46 34 L52 34 Z" fill="#5a5f68" ' + S(2) + '/>',
    '<path d="M55 27 L65 27 L65 43 L55 43 Z" fill="#5a5f68" ' + S(2) + '/>',
    '<path d="M56 28.5 L64 28.5 L64 41.5 L56 41.5 Z M47.5 35.5 L72.5 35.5 L72.5 38.5 L47.5 38.5 Z" fill="#5a5f68"/>',
    '<circle cx="82" cy="40" r="2.2" fill="#c96a2a" opacity=".8"/><circle cx="36" cy="64" r="1.8" fill="#c96a2a" opacity=".8"/>',
    ojos('saltones', y=56, dx=12), boca('risa', y=72),
    mejillas('#ff7a6a', .4, 66),
])

P[:] = P[PRIMEROS:] + P[:PRIMEROS]

# ------------------------------------------------------------------ Gagagu: el rey, con el logo de Joven Inversor
with open(os.path.join(AQUI, 'ji_mark_orange.png'), 'rb') as f:
    LOGO_JI = 'data:image/png;base64,' + base64.b64encode(f.read()).decode()
NARANJA, NEGRO, ORO = '#FF9C00', '#14110f', '#f5c518'
p = PIEL['medio']


def cae(contenido, x, retraso, dur=3.4):
    return f'<g class="cae" style="animation-duration:{dur}s;animation-delay:-{retraso}s"><g transform="translate({x} 0)">{contenido}</g></g>'


rayos = ''.join(f'<path d="M60 60 L{60 + 90 * __import__("math").cos(a * 3.14159 / 180):.1f} {60 + 90 * __import__("math").sin(a * 3.14159 / 180):.1f} '
                f'L{60 + 90 * __import__("math").cos((a + 15) * 3.14159 / 180):.1f} {60 + 90 * __import__("math").sin((a + 15) * 3.14159 / 180):.1f} Z" fill="{NARANJA}" opacity=".16"/>'
                for a in range(0, 360, 30))
moneda = lambda x, y, r: f'<circle cx="{x}" cy="{y}" r="{r}" fill="{ORO}" {S(1.6)}/><circle cx="{x}" cy="{y}" r="{r * .62}" fill="none" stroke="#c99a0a" stroke-width="1.2"/>'
personaje('gagagu', 'Gagagu', NEGRO, [
    f'<rect width="120" height="120" fill="{NEGRO}"/>',
    # el logo de Joven Inversor como monograma de fondo, al estilo de una marca de lujo
    f'<defs><image id="ji" href="{LOGO_JI}" width="15" height="15.1"/></defs>',
    ''.join(f'<use href="#ji" x="{x}" y="{y}" opacity=".9"/>' for fila, y in enumerate(range(-6, 120, 21)) for x in range(-8 + (fila % 2) * 11, 124, 22)),
    f'<circle cx="60" cy="60" r="60" fill="url(#brillo)"/><g class="rayos">{rayos}</g>',
    cae(billete(0, -14, 20), 12, 0), cae(billete(0, -14, -25), 104, 1.1), cae(billete(0, -14, 10), 30, 2.3, 3.8),
    cae(billete(0, -14, -12), 92, 2.9, 3.0), cae(moneda(0, -10, 4.5), 20, 1.7, 2.8), cae(moneda(0, -10, 4), 100, .6, 3.1),
    # oro apilado y la flecha que sube
    ''.join(f'<path d="M{x} {y} L{x + 16} {y} L{x + 13} {y - 7} L{x + 3} {y - 7} Z" fill="{ORO}" {S(1.6)}/><path d="M{x + 4} {y - 5.5} L{x + 12} {y - 5.5}" stroke="#fff6c2" stroke-width="1.2"/>'
            for x, y in [(4, 112), (20, 112), (12, 105)]),
    # capa naranja con armiño
    f'<path d="M2 124 C4 96 22 84 44 84 L76 84 C98 84 116 96 118 124 Z" fill="{NARANJA}" {S()}/>',
    f'<path d="M8 124 C10 104 26 94 42 92 L46 102 C32 104 22 112 20 124 Z M112 124 C110 104 94 94 78 92 L74 102 C88 104 98 112 100 124 Z" fill="#fbf6ec" {S(2)}/>',
    ''.join(f'<path d="M{x} {y} l1.2 2.6 l-2.4 0 Z" fill="{T}"/>' for x, y in [(16, 112), (24, 104), (30, 114), (36, 98), (104, 112), (96, 104), (90, 114), (84, 98)]),
    # traje negro, camisa y corbata naranja
    f'<path d="M38 124 L44 94 Q60 100 76 94 L82 124 Z" fill="{NEGRO}" {S()}/>',
    '<path d="M50 94 L60 112 L70 94 Q60 98 50 94 Z" fill="#fbf6ec" ' + S(2) + '/>',
    f'<path d="M57.5 98 L62.5 98 L61.5 103 L58.5 103 Z M58.5 103 L61.5 103 L63.5 118 L60 122 L56.5 118 Z" fill="{NARANJA}" {S(1.4)}/>',
    cuello(p),
    # cadena de oro con medalla JI
    f'<path d="M44 90 Q60 120 76 90" fill="none" stroke="{T}" stroke-width="4.4"/><path d="M44 90 Q60 120 76 90" fill="none" stroke="{ORO}" stroke-width="2.6" stroke-dasharray="3 1.4"/>',
    f'<circle cx="60" cy="110" r="8.5" fill="{ORO}" {S(2)}/><circle cx="60" cy="110" r="6.3" fill="{NEGRO}"/>',
    f'<image href="{LOGO_JI}" x="55.2" y="105.2" width="9.6" height="9.7"/>',
    cabeza(p),
    '<path d="M33 52 C31 34 42 26 58 26 C76 24 90 32 87 52 C84 42 78 38 70 37 C74 32 64 30 58 34 C50 32 40 38 33 52 Z" fill="#1d1410" ' + S() + '/>',
    # corona
    f'<path d="M30 40 L28 14 L41 26 L50 6 L60 22 L70 6 L79 26 L92 14 L90 40 Q60 34 30 40 Z" fill="{ORO}" {S()}/>',
    f'<path d="M31 34 Q60 28 89 34 L90 40 Q60 34 30 40 Z" fill="#e0a50a" {S(2)}/>',
    ''.join(f'<circle cx="{x}" cy="{y}" r="{r}" fill="{c}" {S(1.4)}/>' for x, y, r, c in [(50, 6, 2.6, '#e0245e'), (70, 6, 2.6, '#e0245e'), (28, 14, 2.2, '#3b86d8'), (92, 14, 2.2, '#3b86d8')]),
    f'<path d="M60 22 L64 27 L60 32 L56 27 Z" fill="#3fd0a0" {S(1.4)}/>',
    ''.join(f'<circle cx="{x}" cy="37" r="1.6" fill="#fff6c2"/>' for x in (38, 48, 72, 82)),
    # cara
    ojos('canchero'), cejas('picara', '#1d1410', y=47), nariz('larga'),
    boca('dientes', y=79),
    '<path d="M61 76.6 L63.6 76.6 L64 81 L61 81 Z" fill="#7fdfff"/><path d="M61.6 77.4 L62.6 78.6" stroke="#fff" stroke-width=".9"/>',
    mejillas('#e0574a', .35),
    # cetro: la flecha que sube
    f'<path d="M86 118 L106 76" stroke="{T}" stroke-width="7" stroke-linecap="round"/><path d="M86 118 L106 76" stroke="{ORO}" stroke-width="4" stroke-linecap="round"/>',
    f'<path d="M98 74 L110 66 L111 81 Z" fill="#2fc46a" {S(2)}/>',
    # destellos
    ''.join(f'<g class="titila" style="animation-delay:-{d}s">{estrella(x, y, r, "#fff6c2")}</g>' for x, y, r, d in [(22, 30, 4, 0), (100, 44, 3.6, .7), (18, 80, 3, 1.3), (64, 16, 2.6, .4), (40, 62, 0, 0)]),
], destacado=True, estilo='''
.rayos{transform-origin:60px 60px;animation:girar 26s linear infinite}
.cae{animation:caer 3.4s linear infinite}
.titila{transform-box:fill-box;transform-origin:center;animation:titilar 1.6s ease-in-out infinite}
@keyframes girar{to{transform:rotate(360deg)}}
@keyframes caer{from{transform:translateY(-10px)}to{transform:translateY(150px)}}
@keyframes titilar{0%,100%{opacity:.2;transform:scale(.5)}50%{opacity:1;transform:scale(1.15)}}
@media (prefers-reduced-motion: reduce){.rayos,.cae,.titila{animation:none}}''')
P.insert(0, P.pop())


def svg(per):
    cuerpo = ''.join(per['capas'])
    estilo = f'<style>{per["estilo"]}</style>' if per['estilo'] else ''
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" role="img" aria-label="{per["nombre"]}">{estilo}'
            f'<defs><clipPath id="todo"><circle cx="60" cy="60" r="60"/></clipPath>{TORSO}'
            f'<radialGradient id="brillo"><stop offset=".15" stop-color="#ffb02e" stop-opacity=".55"/><stop offset=".75" stop-color="#14110f" stop-opacity="0"/></radialGradient></defs>'
            f'<g clip-path="url(#todo)"><rect width="120" height="120" fill="{per["fondo"]}"/>'
            f'<circle cx="60" cy="60" r="46" fill="#ffffff" opacity=".12"/>{cuerpo}</g></svg>')


if __name__ == '__main__':
    os.makedirs(SALIDA, exist_ok=True)
    for per in P:
        with open(os.path.join(SALIDA, per['id'] + '.svg'), 'w', encoding='utf-8') as f:
            f.write(svg(per))
    lista = [dict({'id': x['id'], 'nombre': x['nombre'], 'fondo': x['fondo']},
                  **({'exclusivo': True} if x['exclusivo'] else {}), **({'destacado': True} if x['destacado'] else {})) for x in P]
    with open(os.path.join(AQUI, '..', 'public', 'personajes.js'), 'w', encoding='utf-8') as f:
        f.write('/* Generado por herramientas/personajes.py: la lista de personajes que se pueden elegir. */\n')
        f.write('(function (raiz, fabrica) {\n'
                "  if (typeof module === 'object' && module.exports) module.exports = fabrica();\n"
                '  else raiz.Personajes = fabrica();\n'
                "})(typeof self !== 'undefined' ? self : this, function () {\n"
                '  return ' + json.dumps(lista, ensure_ascii=False, indent=2).replace('\n', '\n  ') + ';\n});\n')
    print(len(P), 'personajes')
