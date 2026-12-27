"""Opens the example flight plans with pymavlink, the library ArduPilot's own tools use."""
from pathlib import Path
from pymavlink import mavwp
from pymavlink.dialects.v20 import ardupilotmega as mav

docs = Path(__file__).resolve().parent.parent / "docs"
switch = {"megha": (mav.MAV_CMD_DO_SET_CAM_TRIGG_DIST, "camera"), "aakash": (mav.MAV_CMD_DO_SPRAYER, "sprayer")}
for name, (command, what) in switch.items():
    plan = mavwp.MAVWPLoader()
    count = plan.load(str(docs / f"{name}-example.waypoints"))
    items = [plan.wp(i) for i in range(count)]
    places = [i for i in items if i.command == mav.MAV_CMD_NAV_WAYPOINT]
    states = [i.param1 > 0 for i in items if i.command == command]
    assert all(abs(p.x - 12.5) < 0.002 and abs(p.y - 79.9) < 0.002 for p in places), "a waypoint is outside the village"
    assert items[1].command == mav.MAV_CMD_NAV_TAKEOFF and items[-1].command == mav.MAV_CMD_NAV_RETURN_TO_LAUNCH
    assert states and all(on == (n % 2 == 0) for n, on in enumerate(states)) and not states[-1], f"{what} is left on"
    print(f"{name}: {count} items, {what} switched on {sum(states)} times and always off again")
