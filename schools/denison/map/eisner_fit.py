"""Eisner survey frame. U across Broadway, V toward College Street, metres."""
from math import cos,sin
angle=-.0774
ox,oy=-151.737,-310.043
c,s=cos(angle),sin(angle)
def xy(u,v):return ox+c*u-s*v,oy+s*u+c*v
def uv(x,y):return c*(x-ox)+s*(y-oy),c*(y-oy)-s*(x-ox)
way=386127022
low=-35.96
high=-32.04
