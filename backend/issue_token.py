"""Private desktop display. No terminal output, automatic copying or file writes."""
import hashlib
import secrets


def generate():
    token = secrets.token_urlsafe(32)
    return token, hashlib.sha256(token.encode("ascii")).hexdigest()


def main():
    import tkinter as tk
    from tkinter import ttk

    root = tk.Tk()
    root.title("VoxPilot | New personal token")
    root.resizable(False, False)
    token, digest = generate()
    fields = []
    for label, value in (("Personal token for password manager", token),
                         ("Server digest for VOXPILOT_TOKEN_HASHES", digest)):
        ttk.Label(root, text=label).pack(anchor="w", padx=18, pady=6)
        entry = ttk.Entry(root, width=74, show="*", exportselection=False)
        entry.insert(0, value)
        entry.configure(state="readonly")
        entry.pack(padx=18, pady=6)
        fields.append(entry)

    def reveal(mask=""):
        for entry in fields:
            entry.configure(show=mask)
        if not mask:
            root.after(20000, reveal, "*")

    ttk.Button(root, text="Reveal for 20 seconds", command=reveal).pack(pady=10)
    ttk.Label(root, text="Closes after 3 minutes. Nothing is saved automatically.").pack(pady=8)
    root.after(180000, root.destroy)
    root.mainloop()


if __name__ == "__main__":
    main()
