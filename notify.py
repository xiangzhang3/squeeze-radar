"""Local notifications only in the community build."""
LABELS = dict(ignition="Confirmed",lost="Confirmation lost",oi="OI spike",ls="L/S crossed",
              volume="Volume spike",breakout="20H breakout")


def send(event):
    return False
