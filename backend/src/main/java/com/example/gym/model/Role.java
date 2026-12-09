package com.example.gym.model;

public enum Role {
    SUDO,
    // Dueño de tienda: the same as an admin, plus filling in the shop's data (name, RUC). There can be several;
    // only SUDO creates them, and each one acts under their own user, so changes keep their name.
    // SUDO is the owner of the platform, not of the shop: it does not edit the shop's data.
    OWNER,
    // Shown as "Supervisor": runs the daily operation. Unlike the owner, it can't change prices or costs,
    // see reports, cancel accounts, delete clients or products, or edit the shop's data.
    ADMIN,
    USER,
    ACCESS
}
