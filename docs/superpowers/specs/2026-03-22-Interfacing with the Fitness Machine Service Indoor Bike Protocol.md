# Instructions for Receiving RPM and Power Values from a Smart Trainer

To receive training data such as **RPM (cadence)** and **Power (wattage)** from a smart trainer (identified as an **Indoor Bike** in the specifications), an application must interact with the **Fitness Machine Service (FTMS)**.

Assuming a connection is already established, follow these steps to obtain the data:

### Step 1: Locate the Service and Characteristic

Your application needs to interact with the following UUIDs:

- **Service UUID:** `0x1826` (Fitness Machine Service).
- **Characteristic UUID:** `0x2AD2` (Indoor Bike Data).

### Step 2: Enable Notifications

The smart trainer does not broadcast training data automatically; the collector (app) must subscribe to updates by writing to the **Client Characteristic Configuration Descriptor (CCCD)**.

- **Command to Send:** Write `0x01 0x00` (Enable Notifications) to the CCCD (UUID `0x2902`) of the Indoor Bike Data characteristic (`0x2AD2`).
- **Response from Trainer:** A standard GATT Write Response confirming the operation was successful.

### Step 3: Receive and Parse Data Notifications

Once notifications are enabled, the trainer will send data records at a regular interval, typically **once per second**.

#### Parsing the Flags Field

The first field in the received notification is the **Flags field (16-bit UINT)**. It determines which data fields are present in that specific packet:

- **To check for RPM:** Verify if **Bit 2** (Instantaneous Cadence) is set to **1**.
- **To check for Power:** Verify if **Bit 6** (Instantaneous Power) is set to **1**.

_Note: All data is transmitted with the least significant octet first (little-endian)._

#### Interpreting the Values

If the relevant flag bits are set, the fields can be read from their respective positions in the packet and converted using the specified resolutions:

1.  **Instantaneous Cadence (RPM):**
    - **Resolution:** 0.5 1/minute.
    - **Calculation:** `RPM = Received UINT16 Value × 0.5`.

2.  **Instantaneous Power (Watts):**
    - **Resolution:** 1.0 Watt.
    - **Calculation:** `Power = Received SINT16 Value × 1.0`.

### Summary of Protocol Interaction

| Action           | UUID            | Command (HEX)      | Response/Data                                     |
| :--------------- | :-------------- | :----------------- | :------------------------------------------------ |
| **Enable Data**  | `0x2902` (CCCD) | `0x0100`           | Write Response (Success)                          |
| **Receive Data** | `0x2AD2`        | N/A (Notification) | `Flags` + `Data Fields` (Speed, RPM, Power, etc.) |

**Handling Large Data Packets:**
If the total data record (containing speed, cadence, power, etc.) exceeds the Maximum Transmission Unit (MTU) size, the trainer will split the record into multiple notifications. In this case, **Bit 0** (More Data) of the Flags field will be set to **1** in the initial notifications and **0** in the final notification of the set.

# Characteristic 0x2ACC

Based on the provided sources, **0x2ACC** is not a Bluetooth service ID, but rather the UUID for the **Fitness Machine Feature characteristic**. This characteristic is a mandatory component of the **Fitness Machine Service (FTMS)**, which uses the service UUID **0x1826**.

The **Fitness Machine Feature characteristic (0x2ACC)** is used for the following purposes:

- **Describing Device Capabilities:** It informs a client (such as a training app or mobile phone) which specific features and functions the fitness machine supports.
- **Adapting the User Interface:** By reading this characteristic, an app can adapt its display to only show features the machine actually provides (for example, if the machine does not support inclination, the app can hide those controls).
- **Defining Data Fields:** It determines which data bits in other characteristics (like the Flags fields in Treadmill or Indoor Bike data) the client should expect to receive.

### Information Contained in 0x2ACC

The characteristic consists of two 32-bit fields:

1.  **Fitness Machine Features Field:** A bitmask indicating supported data types, such as:
    - Cadence, Total Distance, or Inclination.
    - Expended Energy, Heart Rate, and **Power Measurement**.
    - User Data Retention.
2.  **Target Setting Features Field:** A bitmask indicating which control parameters can be remotely set by the app, such as:
    - Speed, Inclination, or Resistance targets.
    - Targeted Power, Heart Rate, or Cadence.
    - Simulation parameters for indoor bikes.

In practice, a "Collector" (your app) must read this characteristic immediately after connecting to a "Server" (the smart trainer) to understand what the device is capable of before attempting to control it or receive data.

The component identified by the UUID **0x2ACC** is the **Fitness Machine Feature characteristic**, a mandatory element of the Fitness Machine Service (FTMS). It is used to describe the supported features and control capabilities of the smart trainer to an app (the Collector).

### How to Use the 0x2ACC Component

**1. What to "Write" (Action to Perform)**
The Fitness Machine Feature characteristic primarily supports **Read** and **Indicate** properties.

- **To Get the Data:** You do not write training data to this characteristic. Instead, the app must perform a **GATT Read** procedure on connection to determine the machine's capabilities.
- **To Enable Updates:** If the machine's features can change during a session (and it supports bonding), you should "write" to its **Client Characteristic Configuration Descriptor (CCCD)** to enable **Indications**. This is done by writing `0x02 0x00` to the CCCD (UUID `0x2902`) associated with 0x2ACC.

**2. How to Handle the Response**

- **Adapt the UI:** The app should use the response to show or hide UI elements (e.g., if power targeting is not supported, the "Set Watts" button should be hidden).
- **Define Data Parsing:** The app uses this information to know which bits to expect in the **Flags field** of data notifications (like Indoor Bike Data).
- **Ignore RFU Bits:** Any bits marked as "Reserved for Future Use" (RFU) that are returned as non-zero should be ignored by the app for compatibility.

### Exact Response Format

The characteristic returns an **8-octet (64-bit)** value, transmitted in **little-endian** order (least significant octet first). It consists of two 32-bit bitfields:

| Field Name                   | Offset (Octets) | Size     | Description                                                    |
| :--------------------------- | :-------------- | :------- | :------------------------------------------------------------- |
| **Fitness Machine Features** | 0               | 4 octets | Bitmask of supported data types (e.g., speed, cadence, power). |
| **Target Setting Features**  | 4               | 4 octets | Bitmask of parameters that can be remotely controlled.         |

### Reporting of RPM (Cadence) and Watts (Power)

The specific capabilities for RPM and Watts are reported in the following bits:

#### **For RPM (Cadence)**

- **Feature Support:** Check **Bit 1** of the Fitness Machine Features field. If set to **1**, the trainer supports reporting **Cadence**.
- **Targeting Support:** Check **Bit 16** of the Target Setting Features field. If set to **1**, the app can remotely set a **Targeted Cadence**.

#### **For Watts (Power)**

- **Feature Support:** Check **Bit 14** of the Fitness Machine Features field. If set to **1**, the trainer supports **Power Measurement**.
- **Targeting Support:** Check **Bit 3** of the Target Setting Features field. If set to **1**, the app can remotely set a **Power Target** (Watt Control).

_(Note: For treadmills specifically, bit 15 of the Features field reports support for "Force on Belt and Power Output," but for an Indoor Bike trainer, bit 14 is the standard for power measurement.)_
