import os,sys
ROOT=os.path.abspath(os.path.join(os.path.dirname(__file__),'..','..'))
sys.path.insert(0,os.path.dirname(__file__))
import subprocess,socket,time,atexit
def up():
  s=socket.socket()
  try:s.connect(('127.0.0.1',8099));s.close();return
  except Exception:pass
  p=subprocess.Popen(['python3','-m','http.server','8099'],cwd=os.path.join(ROOT,'site'),stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
  atexit.register(p.terminate);time.sleep(1)
up()
